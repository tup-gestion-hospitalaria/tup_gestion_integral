import { Professional } from '../models/professional';

export type ProfessionalCardStatus = 'active' | 'no_slots' | 'inactive';

export interface ProfessionalStatusInfo {
  status: ProfessionalCardStatus;
  labelKey: string;
}

export function titledFullName(
  professional: Pick<Professional, 'firstName' | 'lastName' | 'profession' | 'sex'>,
): string {
  const name = `${professional.firstName} ${professional.lastName}`.trim();
  if (professional.profession !== 'medico') {
    return name;
  }
  if (professional.sex === 'F') {
    return `Dra. ${name}`;
  }
  if (professional.sex === 'M') {
    return `Dr. ${name}`;
  }
  return `Dr./Dra. ${name}`;
}

export function licenseDisplayLabel(
  professional: Pick<Professional, 'licenseNumber' | 'licenseJurisdiction'>,
): string {
  const raw = professional.licenseNumber.trim();
  const jurisdiction = professional.licenseJurisdiction.trim();
  if (!raw) {
    return '—';
  }

  if (jurisdiction === 'Nacional') {
    if (/^MN\s/i.test(raw)) {
      return raw;
    }
    const digits = raw.replace(/^MP\s*/i, '').trim();
    return `MN ${digits}`;
  }

  let license = raw;
  if (!/^MP\s/i.test(license)) {
    license = `MP ${license}`;
  }
  return jurisdiction ? `${license} – ${jurisdiction}` : license;
}

export function professionalStatusInfo(
  professional: Pick<Professional, 'active' | 'availability'>,
): ProfessionalStatusInfo {
  if (!professional.active) {
    return { status: 'inactive', labelKey: 'PROFESSIONALS.CARD_STATUS_INACTIVE' };
  }
  const slots = professional.availability ?? [];
  if (slots.length === 0) {
    return { status: 'no_slots', labelKey: 'PROFESSIONALS.CARD_STATUS_NO_SLOTS' };
  }
  return { status: 'active', labelKey: 'PROFESSIONALS.CARD_STATUS_ACTIVE' };
}

export function primarySpecialtyName(
  professional: Pick<Professional, 'specialtyIds'>,
  specialties: { id: string; name: string }[],
): string {
  const firstId = professional.specialtyIds[0];
  if (!firstId) {
    return '—';
  }
  return specialties.find((item) => item.id === firstId)?.name ?? '—';
}
