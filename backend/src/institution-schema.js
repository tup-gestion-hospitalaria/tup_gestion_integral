import { normalizeScheduleSlots } from './schedule-utils.js';

export const INSTITUTION_BUSINESS_FIELDS = [
  'name',
  'address',
  'phone',
  'email',
  'active',
  'openingHours'
];

const PHONE_PATTERN = /^[+\d\s().-]{5,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  if (data.address !== undefined) {
    result.address = typeof data.address === 'string' ? data.address.trim().replace(/\s+/g, ' ') : data.address;
  }

  if (data.phone !== undefined) {
    result.phone = typeof data.phone === 'string' ? data.phone.trim() : data.phone;
  }

  if (data.email !== undefined) {
    result.email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : data.email;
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

function validateContactFields(data) {
  if (data.address !== undefined) {
    if (typeof data.address !== 'string' || data.address.length < 3 || data.address.length > 200) {
      return { ok: false, message: 'La propiedad "address" debe tener entre 3 y 200 caracteres.' };
    }
  }

  if (data.phone !== undefined) {
    if (typeof data.phone !== 'string' || !PHONE_PATTERN.test(data.phone)) {
      return { ok: false, message: 'La propiedad "phone" debe ser un teléfono válido de 5 a 30 caracteres.' };
    }
  }

  if (data.email !== undefined) {
    if (
      typeof data.email !== 'string' ||
      data.email.length > 254 ||
      !EMAIL_PATTERN.test(data.email)
    ) {
      return { ok: false, message: 'La propiedad "email" debe ser un correo electrónico válido.' };
    }
  }

  return { ok: true };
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

  const normalized = normalizeInstitutionInput(data);
  const contacts = validateContactFields(normalized.value);
  if (!contacts.ok) {
    return contacts;
  }

  return {
    ok: true,
    value: {
      name,
      ...(normalized.value.address === undefined ? {} : { address: normalized.value.address }),
      ...(normalized.value.phone === undefined ? {} : { phone: normalized.value.phone }),
      ...(normalized.value.email === undefined ? {} : { email: normalized.value.email }),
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

  const contacts = validateContactFields(value);
  if (!contacts.ok) {
    return contacts;
  }

  return { ok: true, value };
}

export function normalizeStoredInstitution(institution) {
  if (!institution) {
    return null;
  }

  return {
    ...institution,
    address: typeof institution.address === 'string' ? institution.address : '',
    phone: typeof institution.phone === 'string' ? institution.phone : '',
    email: typeof institution.email === 'string' ? institution.email : '',
    openingHours: Array.isArray(institution.openingHours) ? institution.openingHours : [],
    active: institution.active !== false
  };
}
