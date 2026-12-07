import { normalizeScheduleSlots } from './schedule-utils.js';

export const INSTITUTION_BUSINESS_FIELDS = ['name', 'active', 'openingHours'];

export function createAuditFields(actorId, now = new Date().toISOString()) {
  return {
    createdAt: now,
    createdBy: actorId,
    updatedAt: now,
    updatedBy: actorId
  };
}

export function normalizeInstitutionInput(data) {
  const result = {};

  if (data.name !== undefined) {
    result.name = String(data.name).trim().replace(/\s+/g, ' ');
  }

  if (data.active !== undefined) {
    result.active = data.active;
  }

  if (data.openingHours !== undefined) {
    const schedule = normalizeScheduleSlots(data.openingHours, { allowEmpty: true });
    if (!schedule.ok) {
      return { ok: false, message: schedule.message };
    }
    result.openingHours = schedule.value;
  }

  return { ok: true, value: result };
}

export function validateInstitutionCreate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const name = String(data.name ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 120) {
    return { ok: false, message: 'La propiedad "name" debe tener entre 2 y 120 caracteres.' };
  }

  const schedule = normalizeScheduleSlots(data.openingHours ?? [], { allowEmpty: true });
  if (!schedule.ok) {
    return { ok: false, message: schedule.message };
  }

  return {
    ok: true,
    value: {
      name,
      active: true,
      openingHours: schedule.value
    }
  };
}

export function validateInstitutionPatch(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const allowed = new Set(INSTITUTION_BUSINESS_FIELDS);
  const keys = Object.keys(data).filter((key) => data[key] !== undefined);

  if (keys.length === 0) {
    return { ok: false, message: 'No hay campos para actualizar.' };
  }

  for (const key of keys) {
    if (!allowed.has(key)) {
      return { ok: false, message: `La propiedad "${key}" no puede modificarse.` };
    }
  }

  const normalized = normalizeInstitutionInput(data);
  if (!normalized.ok) {
    return normalized;
  }

  const value = normalized.value;

  if (value.name !== undefined) {
    if (value.name.length < 2 || value.name.length > 120) {
      return { ok: false, message: 'La propiedad "name" debe tener entre 2 y 120 caracteres.' };
    }
  }

  if (value.active !== undefined && typeof value.active !== 'boolean') {
    return { ok: false, message: 'La propiedad "active" debe ser booleana.' };
  }

  return { ok: true, value };
}

export function normalizeStoredInstitution(institution) {
  if (!institution) {
    return null;
  }

  return {
    ...institution,
    openingHours: Array.isArray(institution.openingHours) ? institution.openingHours : [],
    active: institution.active !== false
  };
}