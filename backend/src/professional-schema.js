import { isValidCuil, normalizeCuil } from './cuil-utils.js';
import { isValidBirthDate, normalizeDocumentNumber } from './patient-schema.js';
import { normalizeScheduleSlots, validateSlotsWithinOpeningHours } from './schedule-utils.js';
import { normalizeProfessionalAppointmentDurationMinutes } from './professional-appointment-duration.js';

const EMAIL_PATTERN =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export const DOCUMENT_TYPES = ['DNI', 'LC', 'LE', 'PAS'];

export const SEX_VALUES = ['F', 'M', 'X'];

export const PROFESSION_VALUES = [
  'medico',
  'enfermeria',
  'kinesiologia',
  'psicologia',
  'nutricion',
  'odontologia',
  'bioquimica',
  'farmacia',
  'obstetricia',
  'trabajo_social',
  'otro'
];

export const PROFESSIONAL_BUSINESS_FIELDS = [
  'firstName',
  'lastName',
  'documentType',
  'documentNumber',
  'cuil',
  'birthDate',
  'sex',
  'licenseNumber',
  'licenseJurisdiction',
  'profession',
  'email',
  'phone',
  'landline',
  'specialtyIds',
  'userId',
  'availability',
  'appointmentDurationMinutes',
  'acceptsOverbookings',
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

export { isValidCuil, normalizeCuil };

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
  if (data.documentType !== undefined) {
    result.documentType = String(data.documentType).trim().toUpperCase();
  }
  if (data.documentNumber !== undefined) {
    result.documentNumber = normalizeDocumentNumber(data.documentNumber);
  }
  if (data.cuil !== undefined) {
    result.cuil = normalizeCuil(data.cuil);
  }
  if (data.birthDate !== undefined) {
    result.birthDate = String(data.birthDate).trim();
  }
  if (data.sex !== undefined) {
    result.sex = String(data.sex).trim().toUpperCase();
  }
  if (data.licenseNumber !== undefined) {
    result.licenseNumber = normalizeLicense(data.licenseNumber);
  }
  if (data.licenseJurisdiction !== undefined) {
    result.licenseJurisdiction = collapseSpaces(data.licenseJurisdiction);
  }
  if (data.profession !== undefined) {
    result.profession = String(data.profession).trim().toLowerCase();
  }
  if (data.email !== undefined) {
    result.email = String(data.email).trim().toLowerCase();
  }
  if (data.phone !== undefined) {
    result.phone = normalizePhoneDigits(data.phone);
  }
  if (data.landline !== undefined) {
    result.landline = normalizePhoneDigits(data.landline);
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
  if (data.appointmentDurationMinutes !== undefined) {
    const duration = normalizeProfessionalAppointmentDurationMinutes(data.appointmentDurationMinutes);
    if (!duration.ok) {
      return { ok: false, message: duration.message, code: duration.code };
    }
    result.appointmentDurationMinutes = duration.value;
  }
  if (data.acceptsOverbookings !== undefined) {
    result.acceptsOverbookings = data.acceptsOverbookings;
  }
  if (data.active !== undefined) {
    result.active = data.active;
  }

  return { ok: true, value: result };
}

function validateOptionalPhone(field, value) {
  const digits = normalizePhoneDigits(value);
  if (digits.length > 0 && (digits.length < 6 || digits.length > 20)) {
    return {
      ok: false,
      message: `La propiedad "${field}" debe tener entre 6 y 20 dígitos.`
    };
  }
  return null;
}

function validateProfessionalFields(value, { requireAll = false, existing = {} } = {}) {
  const merged = { ...existing, ...value };

  const fields = requireAll ? PROFESSIONAL_BUSINESS_FIELDS : Object.keys(value);

  for (const field of fields) {
    if (
      field === 'active' ||
      field === 'acceptsOverbookings' ||
      field === 'availability' ||
      field === 'appointmentDurationMinutes' ||
      field === 'specialtyIds' ||
      field === 'userId' ||
      field === 'landline'
    ) {
      continue;
    }

    const current = merged[field];
    if (requireAll && (current === undefined || current === null || current === '')) {
      if (field === 'phone') {
        continue;
      }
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

    if (field === 'documentType') {
      if (typeof current !== 'string' || !DOCUMENT_TYPES.includes(current)) {
        return {
          ok: false,
          message: 'La propiedad "documentType" debe ser DNI, LC, LE o PAS.'
        };
      }
    }

    if (field === 'documentNumber') {
      const normalized = normalizeDocumentNumber(current);
      if (normalized.length < 7 || normalized.length > 11) {
        return {
          ok: false,
          message: 'La propiedad "documentNumber" debe tener entre 7 y 11 dígitos.'
        };
      }
    }

    if (field === 'cuil') {
      if (!isValidCuil(current)) {
        return { ok: false, message: 'La propiedad "cuil" no es válida.' };
      }
    }

    if (field === 'birthDate') {
      if (!isValidBirthDate(current)) {
        return {
          ok: false,
          message: 'La propiedad "birthDate" debe tener formato DD-MM-YYYY válido.'
        };
      }
    }

    if (field === 'sex') {
      if (typeof current !== 'string' || !SEX_VALUES.includes(current)) {
        return { ok: false, message: 'La propiedad "sex" debe ser F, M o X.' };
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

    if (field === 'licenseJurisdiction') {
      if (typeof current !== 'string' || current.length < 2 || current.length > 80) {
        return {
          ok: false,
          message: 'La propiedad "licenseJurisdiction" debe tener entre 2 y 80 caracteres.'
        };
      }
    }

    if (field === 'profession') {
      if (typeof current !== 'string' || !PROFESSION_VALUES.includes(current)) {
        return { ok: false, message: 'La propiedad "profession" no es válida.' };
      }
    }

    if (field === 'email') {
      if (typeof current !== 'string' || !EMAIL_PATTERN.test(current)) {
        return { ok: false, message: 'La propiedad "email" no es válida.' };
      }
    }

    if (field === 'phone') {
      const phoneError = validateOptionalPhone('phone', current);
      if (phoneError) {
        return phoneError;
      }
    }
  }

  if (merged.landline !== undefined) {
    const landlineError = validateOptionalPhone('landline', merged.landline);
    if (landlineError) {
      return landlineError;
    }
  }

  if (merged.active !== undefined && typeof merged.active !== 'boolean') {
    return { ok: false, message: 'La propiedad "active" debe ser booleana.' };
  }

  if (
    merged.acceptsOverbookings !== undefined &&
    typeof merged.acceptsOverbookings !== 'boolean'
  ) {
    return { ok: false, message: 'La propiedad "acceptsOverbookings" debe ser booleana.' };
  }

  if (merged.specialtyIds !== undefined && !Array.isArray(merged.specialtyIds)) {
    return { ok: false, message: 'La propiedad "specialtyIds" debe ser un arreglo.' };
  }

  return { ok: true, value: merged };
}

function buildNormalizedProfessional(value) {
  return {
    firstName: value.firstName,
    lastName: value.lastName,
    documentType: value.documentType,
    documentNumber: normalizeDocumentNumber(value.documentNumber),
    cuil: normalizeCuil(value.cuil),
    birthDate: value.birthDate,
    sex: value.sex,
    licenseNumber: normalizeLicense(value.licenseNumber),
    licenseJurisdiction: value.licenseJurisdiction,
    profession: value.profession,
    email: value.email,
    phone: normalizePhoneDigits(value.phone),
    landline: normalizePhoneDigits(value.landline ?? ''),
    specialtyIds: value.specialtyIds ?? [],
    userId: value.userId ?? null,
    availability: value.availability ?? [],
    appointmentDurationMinutes:
      value.appointmentDurationMinutes ??
      normalizeProfessionalAppointmentDurationMinutes(undefined).value,
    acceptsOverbookings: value.acceptsOverbookings === true,
    active: value.active !== false
  };
}

export function validateProfessionalCreate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const normalized = normalizeProfessionalSlice({
    ...data,
    availability: data.availability ?? [],
    appointmentDurationMinutes: data.appointmentDurationMinutes,
    specialtyIds: data.specialtyIds ?? [],
    userId: data.userId ?? null,
    landline: data.landline ?? '',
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
    value: buildNormalizedProfessional(fieldCheck.value)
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

export function parseProfessionalIdentityCheck(query) {
  const excludeId =
    query.excludeId === undefined || String(query.excludeId).trim() === ''
      ? null
      : String(query.excludeId).trim();

  const cuilRaw = query.cuil;
  const cuil = cuilRaw !== undefined ? normalizeCuil(cuilRaw) : '';

  const documentTypeRaw = query.documentType;
  const documentNumberRaw = query.documentNumber;
  const hasDocument = documentNumberRaw !== undefined && String(documentNumberRaw).trim() !== '';
  const documentType =
    documentTypeRaw !== undefined ? String(documentTypeRaw).trim().toUpperCase() : '';
  const documentNumber = hasDocument ? normalizeDocumentNumber(documentNumberRaw) : '';

  if (!cuil && !hasDocument) {
    return {
      ok: false,
      status: 400,
      message: 'Indicá documento o CUIL/CUIT para verificar.'
    };
  }

  if (hasDocument) {
    if (!DOCUMENT_TYPES.includes(documentType)) {
      return {
        ok: false,
        status: 400,
        message: 'El parámetro "documentType" debe ser DNI, LC, LE o PAS.'
      };
    }
    if (documentNumber.length < 7 || documentNumber.length > 11) {
      return {
        ok: false,
        status: 400,
        message: 'El parámetro "documentNumber" debe tener entre 7 y 11 dígitos.'
      };
    }
  }

  if (cuil && !isValidCuil(cuil)) {
    return {
      ok: false,
      status: 400,
      message: 'El parámetro "cuil" no es válido.'
    };
  }

  return {
    ok: true,
    value: {
      documentType: hasDocument ? documentType : null,
      documentNumber: hasDocument ? documentNumber : null,
      cuil: cuil || null,
      excludeId
    }
  };
}

export function normalizeStoredProfessional(professional) {
  if (!professional) {
    return null;
  }

  return {
    ...professional,
    documentType: professional.documentType ?? '',
    documentNumber: professional.documentNumber ?? '',
    cuil: professional.cuil ?? '',
    birthDate: professional.birthDate ?? '',
    sex: professional.sex ?? '',
    licenseJurisdiction: professional.licenseJurisdiction ?? '',
    profession: professional.profession ?? '',
    landline: professional.landline ?? '',
    specialtyIds: Array.isArray(professional.specialtyIds) ? professional.specialtyIds : [],
    availability: Array.isArray(professional.availability) ? professional.availability : [],
    appointmentDurationMinutes: normalizeProfessionalAppointmentDurationMinutes(
      professional.appointmentDurationMinutes
    ).value,
    acceptsOverbookings: professional.acceptsOverbookings === true,
    userId: professional.userId ?? null,
    active: professional.active !== false
  };
}

export function professionalLicenseIndexId(institutionId, licenseNumber) {
  return `${institutionId}__${normalizeLicense(licenseNumber)}`;
}

export function professionalDocumentIndexId(institutionId, documentType, documentNumber) {
  return `${institutionId}__${String(documentType).toUpperCase()}__${normalizeDocumentNumber(documentNumber)}`;
}

export function professionalCuilIndexId(institutionId, cuil) {
  return `${institutionId}__${normalizeCuil(cuil)}`;
}