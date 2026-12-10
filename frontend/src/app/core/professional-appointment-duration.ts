import { Professional } from '../models/professional';

export const DEFAULT_PROFESSIONAL_APPOINTMENT_DURATION_MINUTES = 30;

export const PROFESSIONAL_APPOINTMENT_DURATION_OPTIONS = [15, 20, 30, 45, 60, 90, 120] as const;

export function professionalAppointmentDurationMinutes(
  professional: Pick<Professional, 'appointmentDurationMinutes'> | null | undefined,
): number {
  const value = professional?.appointmentDurationMinutes;
  if (
    typeof value === 'number' &&
    PROFESSIONAL_APPOINTMENT_DURATION_OPTIONS.includes(
      value as (typeof PROFESSIONAL_APPOINTMENT_DURATION_OPTIONS)[number],
    )
  ) {
    return value;
  }
  return DEFAULT_PROFESSIONAL_APPOINTMENT_DURATION_MINUTES;
}
