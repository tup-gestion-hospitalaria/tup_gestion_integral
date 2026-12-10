import {
  assertProfessionalAppointmentInterval,
  attachIntervalFields,
  findAppointmentConflict
} from './appointment-availability.js';
import { filterAndPaginateAppointments, parseAppointmentListQuery } from './appointment-query.js';
import {
  appointmentToResponse,
  assertIntervalWithinAvailability,
  createAuditFields,
  isAllowedTransition,
  normalizeStoredAppointment,
  transitionAction
} from './appointment-schema.js';
import { AppointmentStoreError } from './appointment-store.js';
import { FirestoreAppointmentStoreError } from './firestore-appointment-store.js';

export class AppointmentServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function buildEvent(store, { action, actorId, fromStatus, toStatus, changes, at }) {
  return {
    id: store.createEventId(),
    action,
    at: at ?? new Date().toISOString(),
    actorId,
    fromStatus,
    toStatus,
    changes: changes ?? null
  };
}

export class AppointmentService {
  constructor(appointmentStore, dependencies) {
    this.store = appointmentStore;
    this.patientService = dependencies.patientService;
    this.professionalService = dependencies.professionalService;
  }

  handleStoreError(error) {
    if (
      error instanceof AppointmentStoreError ||
      error instanceof FirestoreAppointmentStoreError
    ) {
      throw new AppointmentServiceError(409, error.message, error.code);
    }

    if (error?.code === 'VERSION_CONFLICT') {
      throw new AppointmentServiceError(
        409,
        'El turno fue modificado por otro usuario.',
        'VERSION_CONFLICT'
      );
    }

    if (error?.code === 'NOT_FOUND') {
      throw new AppointmentServiceError(404, 'Turno no encontrado.', 'NOT_FOUND');
    }

    throw error;
  }

  assertInstitutionActor(actor) {
    const institutionId = actor.institutionId ?? actor.userProfile?.institutionId ?? null;
    if (!institutionId) {
      throw new AppointmentServiceError(
        403,
        'Tu cuenta no pertenece a una institución.',
        'NO_INSTITUTION'
      );
    }
    return institutionId;
  }

  assertTransitionPermission(_appointment, _actor, toStatus) {
    const matrix = {
      user: {
        pending: ['confirmed', 'cancelled'],
        confirmed: ['attended', 'absent', 'cancelled']
      },
      admin: {
        pending: ['confirmed', 'cancelled'],
        confirmed: ['attended', 'absent', 'cancelled']
      }
    };

    const role = _actor.role === 'admin' ? 'admin' : 'user';
    const allowed = matrix[role][_appointment.status] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new AppointmentServiceError(
        403,
        'No tenés permiso para aplicar esa transición.',
        'FORBIDDEN'
      );
    }
  }

  async assertPatientBookable(patientId) {
    const patient = await this.patientService.getById(patientId);
    if (!patient) {
      throw new AppointmentServiceError(404, 'Paciente no encontrado.', 'PATIENT_NOT_FOUND');
    }

    if (patient.active === false) {
      throw new AppointmentServiceError(
        409,
        'No se puede agendar un turno para un paciente inactivo.',
        'PATIENT_INACTIVE'
      );
    }

    return patient;
  }

  async assertProfessionalBookable(professionalId, institutionId) {
    const professional = await this.professionalService.getById(professionalId, institutionId);
    if (!professional) {
      throw new AppointmentServiceError(404, 'Profesional no encontrado.', 'PROFESSIONAL_NOT_FOUND');
    }

    if (professional.active === false) {
      throw new AppointmentServiceError(
        409,
        'No se puede agendar un turno con un profesional inactivo.',
        'PROFESSIONAL_INACTIVE'
      );
    }

    return professional;
  }

  async assertNoConflicts({
    professionalCandidates,
    patientCandidates,
    interval,
    excludeId,
    ignoreProfessionalConflict = false
  }) {
    if (!ignoreProfessionalConflict) {
      const professionalConflict = findAppointmentConflict(
        professionalCandidates,
        interval,
        { excludeId, field: 'professionalId' }
      );
      if (professionalConflict) {
        throw new AppointmentServiceError(
          409,
          'El profesional ya tiene un turno en ese horario.',
          professionalConflict
        );
      }
    }

    const patientConflict = findAppointmentConflict(patientCandidates, interval, {
      excludeId,
      field: 'patientId'
    });
    if (patientConflict) {
      throw new AppointmentServiceError(
        409,
        'El paciente ya tiene un turno en ese horario.',
        patientConflict
      );
    }
  }

  async list(institutionId, query) {
    const parsed = parseAppointmentListQuery(query);
    if (!parsed.ok) {
      throw new AppointmentServiceError(parsed.status, parsed.message, 'INVALID_QUERY');
    }

    const appointments = (await this.store.listAll())
      .filter((item) => item.institutionId === institutionId)
      .map((item) => appointmentToResponse(item));

    return filterAndPaginateAppointments(appointments, parsed.value);
  }

  async getById(id, institutionId, { includeHistory = false } = {}) {
    const appointment = normalizeStoredAppointment(await this.store.findById(id));
    if (!appointment || appointment.institutionId !== institutionId) {
      return null;
    }

    const response = appointmentToResponse(appointment);
    if (!includeHistory) {
      return response;
    }

    const history = await this.store.listEvents(id);
    history.sort((left, right) => left.at.localeCompare(right.at));
    return { ...response, history };
  }

  async create(input, actor) {
    const institutionId = this.assertInstitutionActor(actor);
    const professional = await this.assertProfessionalBookable(input.professionalId, institutionId);
    await this.assertPatientBookable(input.patientId);

    const overbooking = input.overbooking === true;
    if (overbooking && professional.acceptsOverbookings !== true) {
      throw new AppointmentServiceError(
        409,
        'Este profesional no acepta sobreturnos.',
        'OVERBOOKING_NOT_ALLOWED'
      );
    }

    const availabilityCheck = assertIntervalWithinAvailability(
      input.interval,
      professional.availability
    );
    if (!availabilityCheck.ok) {
      throw new AppointmentServiceError(
        409,
        availabilityCheck.message,
        availabilityCheck.code
      );
    }

    const durationCheck = assertProfessionalAppointmentInterval(input.interval, professional, {
      overbooking
    });
    if (!durationCheck.ok) {
      throw new AppointmentServiceError(409, durationCheck.message, durationCheck.code);
    }

    const now = new Date().toISOString();
    const id = this.store.createId();
    const audit = createAuditFields(actor.uid, now);

    const appointment = attachIntervalFields(
      {
        id,
        institutionId,
        professionalId: input.professionalId,
        patientId: input.patientId,
        status: 'pending',
        reason: input.reason,
        notes: input.notes,
        overbooking,
        version: 1,
        ...audit
      },
      input.interval
    );

    const event = buildEvent(this.store, {
      action: 'appointment.created',
      actorId: actor.uid,
      fromStatus: null,
      toStatus: 'pending',
      changes: {
        startsAt: appointment.startsAt,
        endsAt: appointment.endsAt
      },
      at: now
    });

    try {
      const saved = await this.store.saveAtomic({
        appointment,
        event,
        onBeforeSave: async ({ professionalCandidates, patientCandidates }) => {
          await this.assertNoConflicts({
            professionalCandidates,
            patientCandidates,
            interval: input.interval,
            excludeId: null,
            ignoreProfessionalConflict: overbooking
          });
        }
      });

      return appointmentToResponse(saved);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async patch(id, input, actor) {
    const institutionId = this.assertInstitutionActor(actor);
    const existing = normalizeStoredAppointment(await this.store.findById(id));

    if (!existing || existing.institutionId !== institutionId) {
      return null;
    }

    if (!['pending', 'confirmed'].includes(existing.status)) {
      throw new AppointmentServiceError(
        409,
        'Solo se pueden reprogramar turnos pendientes o confirmados.',
        'INVALID_STATUS'
      );
    }

    if (existing.version !== input.version) {
      throw new AppointmentServiceError(
        409,
        'El turno fue modificado por otro usuario.',
        'VERSION_CONFLICT'
      );
    }

    const professional = await this.assertProfessionalBookable(
      existing.professionalId,
      institutionId
    );
    await this.assertPatientBookable(existing.patientId);

    const interval =
      input.interval ??
      {
        startsAt: existing.startsAt,
        endsAt: existing.endsAt,
        date: existing.date,
        dayOfWeek: existing.dayOfWeek,
        startMinutes: existing.startMinutes,
        endMinutes: existing.endMinutes
      };

    const availabilityCheck = assertIntervalWithinAvailability(
      interval,
      professional.availability
    );
    if (!availabilityCheck.ok) {
      throw new AppointmentServiceError(
        409,
        availabilityCheck.message,
        availabilityCheck.code
      );
    }

    const durationCheck = assertProfessionalAppointmentInterval(interval, professional);
    if (!durationCheck.ok) {
      throw new AppointmentServiceError(409, durationCheck.message, durationCheck.code);
    }

    const now = new Date().toISOString();
    const nextVersion = existing.version + 1;
    const appointment = attachIntervalFields(
      {
        ...existing,
        reason: input.reason !== undefined ? input.reason : existing.reason,
        notes: input.notes !== undefined ? input.notes : existing.notes,
        version: nextVersion,
        updatedAt: now,
        updatedBy: actor.uid
      },
      interval
    );

    const event = buildEvent(this.store, {
      action: 'appointment.rescheduled',
      actorId: actor.uid,
      fromStatus: existing.status,
      toStatus: existing.status,
      changes: {
        startsAt: appointment.startsAt,
        endsAt: appointment.endsAt
      },
      at: now
    });

    try {
      const saved = await this.store.saveAtomic({
        appointment,
        event,
        onBeforeSave: async ({ professionalCandidates, patientCandidates }) => {
          await this.assertNoConflicts({
            professionalCandidates,
            patientCandidates,
            interval,
            excludeId: id
          });
        }
      });

      return appointmentToResponse(saved);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async transition(id, input, actor) {
    const institutionId = this.assertInstitutionActor(actor);
    const existing = normalizeStoredAppointment(await this.store.findById(id));

    if (!existing || existing.institutionId !== institutionId) {
      return null;
    }

    if (existing.version !== input.version) {
      throw new AppointmentServiceError(
        409,
        'El turno fue modificado por otro usuario.',
        'VERSION_CONFLICT'
      );
    }

    if (!isAllowedTransition(existing.status, input.status)) {
      throw new AppointmentServiceError(
        409,
        'La transición solicitada no está permitida.',
        'INVALID_TRANSITION'
      );
    }

    this.assertTransitionPermission(existing, actor, input.status);

    const now = new Date().toISOString();
    const appointment = {
      ...existing,
      status: input.status,
      version: existing.version + 1,
      updatedAt: now,
      updatedBy: actor.uid
    };

    if (input.status === 'cancelled' && input.reason) {
      appointment.notes = appointment.notes
        ? `${appointment.notes}\n${input.reason}`
        : input.reason;
    }

    const event = buildEvent(this.store, {
      action: transitionAction(input.status),
      actorId: actor.uid,
      fromStatus: existing.status,
      toStatus: input.status,
      changes: input.reason ? { reason: input.reason } : null,
      at: now
    });

    try {
      const saved = await this.store.saveAtomic({
        appointment,
        event,
        onBeforeSave: async () => {}
      });

      return appointmentToResponse(saved);
    } catch (error) {
      this.handleStoreError(error);
    }
  }
}

export function createAppointmentService(options) {
  return new AppointmentService(options.appointmentStore, {
    patientService: options.patientService,
    professionalService: options.professionalService
  });
}