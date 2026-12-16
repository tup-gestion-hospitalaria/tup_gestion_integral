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
import { effectiveRole } from './user-roles.js';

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
    this.specialtyService = dependencies.specialtyService;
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

  assertManagementPermission(actor) {
    if (!['admin', 'administrative'].includes(effectiveRole(actor.role))) {
      throw new AppointmentServiceError(403, 'No tenés permiso para gestionar turnos.', 'FORBIDDEN');
    }
  }

  async linkedProfessional(actor, institutionId) {
    if (effectiveRole(actor.role) !== 'professional') {
      return null;
    }

    const professional = await this.professionalService.getByUserId(actor.uid, institutionId);
    if (!professional) {
      throw new AppointmentServiceError(
        403,
        'Tu cuenta no está vinculada a un profesional de la institución.',
        'PROFESSIONAL_LINK_REQUIRED'
      );
    }
    return professional;
  }

  async assertTransitionPermission(appointment, actor, toStatus, institutionId) {
    const matrix = {
      administrative: {
        pending: ['confirmed', 'cancelled'],
        confirmed: ['cancelled']
      },
      admin: {
        pending: ['confirmed', 'cancelled'],
        confirmed: ['attended', 'absent', 'cancelled']
      },
      professional: {
        confirmed: ['attended', 'absent']
      }
    };

    const role = effectiveRole(actor.role);
    const allowed = matrix[role]?.[appointment.status] ?? [];
    if (!allowed.includes(toStatus)) {
      throw new AppointmentServiceError(
        403,
        'No tenés permiso para aplicar esa transición.',
        'FORBIDDEN'
      );
    }

    if (role === 'professional') {
      const professional = await this.linkedProfessional(actor, institutionId);
      if (professional.id !== appointment.professionalId) {
        throw new AppointmentServiceError(403, 'Solo podés actualizar tus propios turnos.', 'FORBIDDEN');
      }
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

  async assertSpecialtyBookable(specialtyId, professional, institutionId) {
    const specialty = await this.specialtyService.getById(specialtyId, institutionId);
    if (!specialty) {
      throw new AppointmentServiceError(404, 'Especialidad no encontrada.', 'SPECIALTY_NOT_FOUND');
    }
    if (specialty.active === false) {
      throw new AppointmentServiceError(409, 'La especialidad está inactiva.', 'SPECIALTY_INACTIVE');
    }
    if (!(professional.specialtyIds ?? []).includes(specialty.id)) {
      throw new AppointmentServiceError(
        409,
        'La especialidad no corresponde al profesional.',
        'PROFESSIONAL_SPECIALTY_MISMATCH'
      );
    }
    return specialty;
  }

  assertTransactionalResources({ professional, specialty }, appointment) {
    if (!professional || professional.institutionId !== appointment.institutionId) {
      throw new AppointmentServiceError(404, 'Profesional no encontrado.', 'PROFESSIONAL_NOT_FOUND');
    }
    if (professional.active === false) {
      throw new AppointmentServiceError(409, 'El profesional está inactivo.', 'PROFESSIONAL_INACTIVE');
    }
    if (!specialty || specialty.institutionId !== appointment.institutionId) {
      throw new AppointmentServiceError(404, 'Especialidad no encontrada.', 'SPECIALTY_NOT_FOUND');
    }
    if (specialty.active === false) {
      throw new AppointmentServiceError(409, 'La especialidad está inactiva.', 'SPECIALTY_INACTIVE');
    }
    if (!(professional.specialtyIds ?? []).includes(appointment.specialtyId)) {
      throw new AppointmentServiceError(409, 'La especialidad no corresponde al profesional.', 'PROFESSIONAL_SPECIALTY_MISMATCH');
    }
    const availabilityCheck = assertIntervalWithinAvailability(appointment, professional.availability);
    if (!availabilityCheck.ok) {
      throw new AppointmentServiceError(409, availabilityCheck.message, availabilityCheck.code);
    }
    const durationCheck = assertProfessionalAppointmentInterval(appointment, professional);
    if (!durationCheck.ok) {
      throw new AppointmentServiceError(409, durationCheck.message, durationCheck.code);
    }
  }

  async assertNoConflicts({
    professionalCandidates,
    patientCandidates,
    interval,
    excludeId
  }) {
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

  async list(institutionId, query, actor) {
    const parsed = parseAppointmentListQuery(query);
    if (!parsed.ok) {
      throw new AppointmentServiceError(parsed.status, parsed.message, 'INVALID_QUERY');
    }

    const linkedProfessional = await this.linkedProfessional(actor, institutionId);
    const appointments = (await this.store.listAll())
      .filter((item) => item.institutionId === institutionId)
      .filter((item) => !linkedProfessional || item.professionalId === linkedProfessional.id)
      .map((item) => appointmentToResponse(item));

    let professionalIdsForSpecialty;
    if (parsed.value.specialtyId) {
      const professionals = await this.professionalService.listRawByInstitution(institutionId);
      professionalIdsForSpecialty = new Set(
        professionals
          .filter((item) => (item.specialtyIds ?? []).includes(parsed.value.specialtyId))
          .map((item) => item.id)
      );
    }

    return filterAndPaginateAppointments(appointments, parsed.value, {
      professionalIdsForSpecialty
    });
  }

  async getById(id, institutionId, actor, { includeHistory = false } = {}) {
    const appointment = normalizeStoredAppointment(await this.store.findById(id));
    if (!appointment || appointment.institutionId !== institutionId) {
      return null;
    }
    const linkedProfessional = await this.linkedProfessional(actor, institutionId);
    if (linkedProfessional && appointment.professionalId !== linkedProfessional.id) {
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
    this.assertManagementPermission(actor);
    const professional = await this.assertProfessionalBookable(input.professionalId, institutionId);
    await this.assertSpecialtyBookable(input.specialtyId, professional, institutionId);
    await this.assertPatientBookable(input.patientId);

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

    const durationCheck = assertProfessionalAppointmentInterval(input.interval, professional);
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
        specialtyId: input.specialtyId,
        patientId: input.patientId,
        status: 'pending',
        reason: input.reason,
        notes: input.notes,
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
        onBeforeSave: async ({ professionalCandidates, patientCandidates, professional: freshProfessional, specialty }) => {
          if (freshProfessional || specialty) {
            this.assertTransactionalResources({ professional: freshProfessional, specialty }, appointment);
          }
          await this.assertNoConflicts({
            professionalCandidates,
            patientCandidates,
            interval: input.interval,
            excludeId: null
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
    this.assertManagementPermission(actor);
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
    if (!existing.specialtyId) {
      throw new AppointmentServiceError(
        409,
        'El turno preexistente no tiene una especialidad asociada.',
        'APPOINTMENT_SPECIALTY_REQUIRED'
      );
    }
    await this.assertSpecialtyBookable(existing.specialtyId, professional, institutionId);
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
        onBeforeSave: async ({ professionalCandidates, patientCandidates, professional: freshProfessional, specialty }) => {
          if (freshProfessional || specialty) {
            this.assertTransactionalResources({ professional: freshProfessional, specialty }, appointment);
          }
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

    await this.assertTransitionPermission(existing, actor, input.status, institutionId);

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
    professionalService: options.professionalService,
    specialtyService: options.specialtyService
  });
}
