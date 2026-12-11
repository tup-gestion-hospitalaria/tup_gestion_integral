export const DEFAULT_PROFESSIONAL_APPOINTMENT_DURATION_MINUTES = 30;

export const ALLOWED_PROFESSIONAL_APPOINTMENT_DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export function normalizeProfessionalAppointmentDurationMinutes(value) {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: DEFAULT_PROFESSIONAL_APPOINTMENT_DURATION_MINUTES };
  }

  const parsed = Number(value);
  if (
    !Number.isInteger(parsed) ||
    !ALLOWED_PROFESSIONAL_APPOINTMENT_DURATIONS.includes(parsed)
  ) {
    return {
      ok: false,
      message: `La duración del turno debe ser uno de estos valores (minutos): ${ALLOWED_PROFESSIONAL_APPOINTMENT_DURATIONS.join(', ')}.`,
      code: 'INVALID_APPOINTMENT_DURATION'
    };
  }

  return { ok: true, value: parsed };
}

export function resolveProfessionalAppointmentDurationMinutes(professional) {
  const normalized = normalizeProfessionalAppointmentDurationMinutes(
    professional?.appointmentDurationMinutes
  );
  return normalized.ok ? normalized.value : DEFAULT_PROFESSIONAL_APPOINTMENT_DURATION_MINUTES;
}