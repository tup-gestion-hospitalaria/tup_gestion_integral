export const APPOINTMENT_TIMEZONE = 'America/Argentina/Buenos_Aires';

const MIN_DURATION_MINUTES = 15;
const MAX_DURATION_MINUTES = 240;

export function minDurationMinutes() {
  return MIN_DURATION_MINUTES;
}

export function maxDurationMinutes() {
  return MAX_DURATION_MINUTES;
}

function readLocalParts(iso) {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: APPOINTMENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  const parts = formatter.formatToParts(instant);
  const read = (type) => parts.find((part) => part.type === type)?.value;

  const year = Number(read('year'));
  const month = Number(read('month'));
  const day = Number(read('day'));
  const hour = Number(read('hour'));
  const minute = Number(read('minute'));

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute)
  ) {
    return null;
  }

  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dayOfWeek = localDayOfWeek(year, month, day);

  return {
    instant,
    date,
    dayOfWeek,
    startMinutes: hour * 60 + minute,
    hour,
    minute
  };
}

function localDayOfWeek(year, month, day) {
  const utcAnchor = Date.UTC(year, month - 1, day, 12, 0, 0);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: APPOINTMENT_TIMEZONE,
    weekday: 'short'
  }).format(new Date(utcAnchor));

  const map = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return map[weekday] ?? 0;
}

export function parseAppointmentInterval(startsAt, endsAt) {
  if (typeof startsAt !== 'string' || typeof endsAt !== 'string') {
    return { ok: false, message: 'startsAt y endsAt deben ser cadenas ISO 8601.' };
  }

  const start = readLocalParts(startsAt);
  const end = readLocalParts(endsAt);

  if (!start || !end) {
    return { ok: false, message: 'startsAt o endsAt no son fechas válidas.' };
  }

  if (start.date !== end.date) {
    return {
      ok: false,
      message: 'El turno no puede cruzar la medianoche en la zona horaria de la institución.'
    };
  }

  const endMinutes = end.startMinutes;
  if (endMinutes <= start.startMinutes) {
    return { ok: false, message: 'endsAt debe ser posterior a startsAt.' };
  }

  const duration = endMinutes - start.startMinutes;
  if (duration < MIN_DURATION_MINUTES || duration > MAX_DURATION_MINUTES) {
    return {
      ok: false,
      message: `La duración del turno debe estar entre ${MIN_DURATION_MINUTES} y ${MAX_DURATION_MINUTES} minutos.`
    };
  }

  return {
    ok: true,
    value: {
      startsAt: start.instant.toISOString(),
      endsAt: end.instant.toISOString(),
      date: start.date,
      dayOfWeek: start.dayOfWeek,
      startMinutes: start.startMinutes,
      endMinutes
    }
  };
}

export function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}