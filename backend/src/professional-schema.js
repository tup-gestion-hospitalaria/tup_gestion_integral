import { normalizeScheduleSlots, validateSlotsWithinOpeningHours } from './schedule-utils.js';

const EMAIL_PATTERN =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export const PROFESSIONAL_BUSINESS_FIELDS = [
  'firstName',
  'lastName',
  'licenseNumber',
  'email',
  'phone',
  'specialtyIds',
  'userId',
  'availability',
  'active'
];

function collapseSpaces(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeLicense(value) {
  return String(value ?? '').trim().toUpperCase();
}

function normalizePhoneDigits(value) {
  const trimmed = String(value ?? '').trim();
  if (trimmed === '') {
    return '';
  }
  return trimmed.replace(/\D/g, '');
}

export function createAuditFields(actorId, now = new Date().toISOString()) {
  return {
    createdAt: now,
    createdBy: actorId,
    updatedAt: now,
    updatedBy: actorId
  };
}

export function validateAvailabilityAgainstOpening(availability, openingHours) {
  return validateSlotsWithinOpeningHours(availability ?? [], openingHours ?? []);
}

function normalizeProfessionalSlice(data) {
  const result = {};

  if (data.firstName !== undefined) {
    result.firstName = collapseSpaces(data.firstName);
  }
  if (data.lastName !== undefined) {
    result.lastName = collapseSpaces(data.lastName);
  }
  if (data.licenseNumber !== undefined) {
    result.licenseNumber = normalizeLicense(data.licenseNumber);
  }
  if (data.email !== undefined) {
    result.email = String(data.email).trim().toLowerCase();
  }
  if (data.phone !== undefined) {
    result.phone = normalizePhoneDigits(data.phone);
  }
  if (data.specialtyIds !== undefined) {
    result.specialtyIds = Array.isArray(data.specialtyIds)
      ? [...new Set(data.specialtyIds.map((id) => String(id).trim()).filter(Boolean))]
      : [];
  }
  if (data.userId !== undefined) {
    const userId = data.userId === null || data.userId === '' ? null : String(data.userId).trim();
    result.userId = userId;
  }
  if (data.availability !== undefined) {
    const schedule = normalizeScheduleSlots(data.availability, { allowEmpty: true });
    if (!schedule.ok) {
      return { ok: false, message: schedule.message, code: schedule.code };
    }
    result.availability = schedule.value;
  }
  if (data.active !== undefined) {
    result.active = data.active;
  }

  return { ok: true, value: result };
}

function validateProfessionalFields(value, { requireAll = false, existing = {} } = {}) {
  const merged = { ...existing, ...value };

  const fields = requireAll ? PROFESSIONAL_BUSINESS_FIELDS : Object.keys(value);

  for (const field of fields) {
    if (field === 'active' || field === 'availability' || field === 'specialtyIds' || field === 'userId') {
      continue;
    }

    const current = merged[field];
    if (requireAll && (current === undefined || current === null)) {
      return { ok: false, message: `La propiedad "${field}" es obligatoria.` };
    }

    if (field === 'firstName' || field === 'lastName') {
      if (typeof current !== 'string' || current.length < 2 || current.length > 120) {
        return {
          ok: false,
          message: `La propiedad "${field}" debe tener entre 2 y 120 caracteres.`
        };
      }
    }

    if (field === 'licenseNumber') {
      if (typeof current !== 'string' || current.length < 2 || current.length > 40) {
        return {
          ok: false,
          message: 'La propiedad "licenseNumber" debe tener entre 2 y 40 caracteres.'
        };
      }
    }

    if (field === 'email') {
      if (typeof current !== 'string' || !EMAIL_PATTERN.test(current)) {
        return { ok: false, message: 'La propiedad "email" no es válida.' };
      }
    }

    if (field === 'phone') {
      const digits = normalizePhoneDigits(current);
      if (digits.length > 0 && (digits.length < 6 || digits.length > 20)) {
        return { ok: false, message: 'La propiedad "phone" debe tener entre 6 y 20 dígitos.' };
      }
    }
  }

  if (merged.active !== undefined && typeof merged.active !== 'boolean') {
    return { ok: false, message: 'La propiedad "active" debe ser booleana.' };
  }

  if (merged.specialtyIds !== undefined && !Array.isArray(merged.specialtyIds)) {
    return { ok: false, message: 'La propiedad "specialtyIds" debe ser un arreglo.' };
  }

  return { ok: true, value: merged };
}

export function validateProfessionalCreate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const normalized = normalizeProfessionalSlice({
    ...data,
    availability: data.availability ?? [],
    specialtyIds: data.specialtyIds ?? [],
    userId: data.userId ?? null,
    active: data.active !== undefined ? data.active : true
  });

  if (!normalized.ok) {
    return normalized;
  }

  const fieldCheck = validateProfessionalFields(normalized.value, { requireAll: true });
  if (!fieldCheck.ok) {
    return fieldCheck;
  }

  return {
    ok: true,
    value: {
      firstName: fieldCheck.value.firstName,
      lastName: fieldCheck.value.lastName,
      licenseNumber: normalizeLicense(fieldCheck.value.licenseNumber),
      email: fieldCheck.value.email,
      phone: normalizePhoneDigits(fieldCheck.value.phone),
      specialtyIds: fieldCheck.value.specialtyIds ?? [],
      userId: fieldCheck.value.userId ?? null,
      availability: fieldCheck.value.availability ?? [],
      active: fieldCheck.value.active !== false
    }
  };
}

export function validateProfessionalPatch(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const keys = Object.keys(data).filter((key) => data[key] !== undefined);
  if (keys.length === 0) {
    return { ok: false, message: 'No hay campos para actualizar.' };
  }

  for (const key of keys) {
    if (!PROFESSIONAL_BUSINESS_FIELDS.includes(key)) {
      return { ok: false, message: `La propiedad "${key}" no puede modificarse.` };
    }
  }

  const normalized = normalizeProfessionalSlice(data);
  if (!normalized.ok) {
    return normalized;
  }

  const fieldCheck = validateProfessionalFields(normalized.value);
  if (!fieldCheck.ok) {
    return fieldCheck;
  }

  return { ok: true, value: normalized.value };
}

export function validateProfessionalReplace(data) {
  return validateProfessionalCreate(data);
}

export function validateProfessionalAvailability(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  if (data.availability === undefined) {
    return { ok: false, message: 'La propiedad "availability" es obligatoria.' };
  }

  const normalized = normalizeProfessionalSlice({ availability: data.availability });
  if (!normalized.ok) {
    return normalized;
  }

  return { ok: true, value: normalized.value.availability };
}

export function normalizeStoredProfessional(professional) {
  if (!professional) {
    return null;
  }

  return {
    ...professional,
    specialtyIds: Array.isArray(professional.specialtyIds) ? professional.specialtyIds : [],
    availability: Array.isArray(professional.availability) ? professional.availability : [],
    userId: professional.userId ?? null,
    active: professional.active !== false
  };
}

export function professionalLicenseIndexId(institutionId, licenseNumber) {
  return `${institutionId}__${normalizeLicense(licenseNumber)}`;
}