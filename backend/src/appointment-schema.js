import { parseAppointmentInterval } from './appointment-datetime.js';
import { appointmentFitsAvailability } from './appointment-availability.js';

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'attended',
  'cancelled',
  'absent'
];

export const TERMINAL_APPOINTMENT_STATUSES = ['attended', 'cancelled', 'absent'];

export const APPOINTMENT_CREATE_FIELDS = [
  'professionalId',
  'specialtyId',
  'patientId',
  'startsAt',
  'endsAt',
  'reason',
  'notes'
];

export const APPOINTMENT_PATCH_FIELDS = ['startsAt', 'endsAt', 'reason', 'notes', 'version'];

export const FORBIDDEN_CLIENT_FIELDS = [
  'status',
  'institutionId',
  'createdAt',
  'createdBy',
  'updatedAt',
  'updatedBy',
  'id',
  'date',
  'dayOfWeek',
  'startMinutes',
  'endMinutes'
];

const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['attended', 'absent', 'cancelled'],
  attended: [],
  cancelled: [],
  absent: []
};

const TRANSITION_ACTIONS = {
  confirmed: 'appointment.confirmed',
  attended: 'appointment.attended',
  absent: 'appointment.absent',
  cancelled: 'appointment.cancelled'
};

export function isAllowedTransition(fromStatus, toStatus) {
  return TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

export function transitionAction(toStatus) {
  return TRANSITION_ACTIONS[toStatus] ?? null;
}

export function createAuditFields(actorId, now = new Date().toISOString()) {
  return {
    createdAt: now,
    createdBy: actorId,
    updatedAt: now,
    updatedBy: actorId
  };
}

function validateReason(reason) {
  if (reason === undefined || reason === null || reason === '') {
    return { ok: true, value: null };
  }

  if (typeof reason !== 'string') {
    return { ok: false, message: 'La propiedad "reason" debe ser texto.' };
  }

  const trimmed = reason.trim();
  if (trimmed.length > 500) {
    return { ok: false, message: 'La propiedad "reason" no puede superar 500 caracteres.' };
  }

  return { ok: true, value: trimmed.length > 0 ? trimmed : null };
}

function validateNotes(notes) {
  if (notes === undefined || notes === null || notes === '') {
    return { ok: true, value: null };
  }

  if (typeof notes !== 'string') {
    return { ok: false, message: 'La propiedad "notes" debe ser texto.' };
  }

  if (notes.length > 2000) {
    return { ok: false, message: 'La propiedad "notes" no puede superar 2000 caracteres.' };
  }

  return { ok: true, value: notes };
}

function validateResourceId(field, value, required = true) {
  if (value === undefined || value === null || value === '') {
    return required
      ? { ok: false, message: `La propiedad "${field}" es obligatoria.` }
      : { ok: true, value: null };
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, message: `La propiedad "${field}" debe ser un texto no vacío.` };
  }

  if (value.trim().length > 128) {
    return { ok: false, message: `La propiedad "${field}" es demasiado larga.` };
  }

  return { ok: true, value: value.trim() };
}

export function validateAppointmentCreateInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  for (const field of FORBIDDEN_CLIENT_FIELDS) {
    if (data[field] !== undefined) {
      return { ok: false, message: `La propiedad "${field}" no puede enviarse al crear.` };
    }
  }

  const professionalId = validateResourceId('professionalId', data.professionalId);
  if (!professionalId.ok) {
    return professionalId;
  }

  for (const field of Object.keys(data)) {
    if (!APPOINTMENT_CREATE_FIELDS.includes(field)) {
      return { ok: false, message: `La propiedad "${field}" no puede enviarse al crear.` };
    }
  }

  const specialtyId = validateResourceId('specialtyId', data.specialtyId);
  if (!specialtyId.ok) {
    return specialtyId;
  }

  const patientId = validateResourceId('patientId', data.patientId);
  if (!patientId.ok) {
    return patientId;
  }

  const interval = parseAppointmentInterval(data.startsAt, data.endsAt);
  if (!interval.ok) {
    return interval;
  }

  const reason = validateReason(data.reason);
  if (!reason.ok) {
    return reason;
  }

  const notes = validateNotes(data.notes);
  if (!notes.ok) {
    return notes;
  }

  return {
    ok: true,
    value: {
      professionalId: professionalId.value,
      specialtyId: specialtyId.value,
      patientId: patientId.value,
      interval: interval.value,
      reason: reason.value,
      notes: notes.value
    }
  };
}

export function validateAppointmentPatchInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  for (const field of FORBIDDEN_CLIENT_FIELDS) {
    if (data[field] !== undefined && field !== 'version') {
      return { ok: false, message: `La propiedad "${field}" no puede modificarse.` };
    }
  }

  const keys = Object.keys(data).filter((key) => data[key] !== undefined);
  if (keys.length === 0) {
    return { ok: false, message: 'No hay campos para actualizar.' };
  }

  for (const key of keys) {
    if (!APPOINTMENT_PATCH_FIELDS.includes(key)) {
      return { ok: false, message: `La propiedad "${key}" no puede modificarse.` };
    }
  }

  if (data.version === undefined) {
    return { ok: false, message: 'La propiedad "version" es obligatoria.' };
  }

  if (!Number.isInteger(data.version) || data.version < 1) {
    return { ok: false, message: 'La propiedad "version" debe ser un entero positivo.' };
  }

  let interval = null;
  if (data.startsAt !== undefined || data.endsAt !== undefined) {
    if (data.startsAt === undefined || data.endsAt === undefined) {
      return {
        ok: false,
        message: 'Para reprogramar deben enviarse startsAt y endsAt juntos.'
      };
    }

    const parsed = parseAppointmentInterval(data.startsAt, data.endsAt);
    if (!parsed.ok) {
      return parsed;
    }
    interval = parsed.value;
  }

  const reason = data.reason !== undefined ? validateReason(data.reason) : { ok: true, value: undefined };
  if (!reason.ok) {
    return reason;
  }

  const notes = data.notes !== undefined ? validateNotes(data.notes) : { ok: true, value: undefined };
  if (!notes.ok) {
    return notes;
  }

  return {
    ok: true,
    value: {
      interval,
      reason: reason.value,
      notes: notes.value,
      version: data.version
    }
  };
}

export function validateTransitionInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  if (!APPOINTMENT_STATUSES.includes(data.status)) {
    return { ok: false, message: 'La propiedad "status" no es válida.' };
  }

  if (!Number.isInteger(data.version) || data.version < 1) {
    return { ok: false, message: 'La propiedad "version" debe ser un entero positivo.' };
  }

  const reason = validateReason(data.reason);
  if (!reason.ok) {
    return reason;
  }

  return {
    ok: true,
    value: {
      status: data.status,
      version: data.version,
      reason: reason.value
    }
  };
}

export function assertIntervalWithinAvailability(interval, availability) {
  if (!appointmentFitsAvailability(interval, availability)) {
    return {
      ok: false,
      message: 'El horario del turno está fuera de la disponibilidad del profesional.',
      code: 'OUTSIDE_AVAILABILITY'
    };
  }

  return { ok: true };
}

export function normalizeStoredAppointment(appointment) {
  if (!appointment) {
    return null;
  }

  return {
    ...appointment,
    reason: appointment.reason ?? null,
    notes: appointment.notes ?? null,
    specialtyId: appointment.specialtyId ?? null,
    version: appointment.version ?? 1
  };
}

export function appointmentToResponse(appointment) {
  const normalized = normalizeStoredAppointment(appointment);
  if (!normalized) {
    return null;
  }

  const { dayOfWeek: _dayOfWeek, startMinutes: _startMinutes, endMinutes: _endMinutes, ...publicFields } =
    normalized;
  return publicFields;
}
