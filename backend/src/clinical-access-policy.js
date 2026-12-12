const HOUR_MS = 60 * 60 * 1000;

function parseHours(value, fallback, name) {
  const parsed = value === undefined || value === null || value === '' ? fallback : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${name} debe ser un número mayor o igual a cero.`);
  }
  return parsed;
}

export function clinicalAccessConfig(environment = process.env) {
  return {
    beforeConfirmedHours: parseHours(
      environment.CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS,
      24,
      'CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS'
    ),
    afterAttendedHours: parseHours(
      environment.CLINICAL_ACCESS_AFTER_ATTENDED_HOURS,
      48,
      'CLINICAL_ACCESS_AFTER_ATTENDED_HOURS'
    )
  };
}

function instant(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.getTime() : null;
}

export function evaluateClinicalAccess(appointment, now, config) {
  const current = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const startsAt = instant(appointment?.startsAt);
  if (!Number.isFinite(current) || startsAt === null) {
    return { allowed: false, reason: 'INVALID_APPOINTMENT_TIME' };
  }

  const opensAt = startsAt - config.beforeConfirmedHours * HOUR_MS;
  if (appointment.status === 'confirmed') {
    const endsAt = instant(appointment.endsAt);
    if (endsAt === null) return { allowed: false, reason: 'INVALID_APPOINTMENT_TIME' };
    return current >= opensAt && current <= endsAt
      ? { allowed: true, reason: 'CONFIRMED_WINDOW' }
      : { allowed: false, reason: 'OUTSIDE_CONFIRMED_WINDOW' };
  }

  if (appointment.status === 'attended') {
    const attendedAt = instant(appointment.attendedAt ?? appointment.updatedAt);
    if (attendedAt === null) return { allowed: false, reason: 'MISSING_ATTENDANCE_TIME' };
    const closesAt = attendedAt + config.afterAttendedHours * HOUR_MS;
    return current >= opensAt && current <= closesAt
      ? { allowed: true, reason: 'ATTENDED_WINDOW' }
      : { allowed: false, reason: 'OUTSIDE_ATTENDED_WINDOW' };
  }

  return {
    allowed: false,
    reason: ['cancelled', 'absent'].includes(appointment.status)
      ? 'APPOINTMENT_REVOKED'
      : 'APPOINTMENT_NOT_AUTHORIZED'
  };
}
