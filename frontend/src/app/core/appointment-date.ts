export const APPOINTMENT_TIMEZONE = 'America/Argentina/Buenos_Aires';

const DAY_LABEL_LOCALE = 'es-AR';

/** Fecha YYYY-MM-DD → etiqueta legible (ej. «martes, 9 de diciembre de 2026»). */
export function formatAppointmentDayLabel(dateYmd: string): string {
  const date = new Date(`${dateYmd}T12:00:00`);
  return new Intl.DateTimeFormat(DAY_LABEL_LOCALE, {
    timeZone: APPOINTMENT_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/** Fecha YYYY-MM-DD → etiqueta corta (ej. «mar. 9/12/2026»). */
export function formatAppointmentDayShort(dateYmd: string): string {
  const date = new Date(`${dateYmd}T12:00:00`);
  return new Intl.DateTimeFormat(DAY_LABEL_LOCALE, {
    timeZone: APPOINTMENT_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatYmd(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APPOINTMENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDaysYmd(ymd: string, days: number): string {
  const base = new Date(`${ymd}T12:00:00`);
  base.setDate(base.getDate() + days);
  return formatYmd(base);
}

/** Cantidad de días naturales inclusive entre dos fechas YYYY-MM-DD. */
export function inclusiveDayCount(fromYmd: string, toYmd: string): number {
  const start = new Date(`${fromYmd}T12:00:00`).getTime();
  const end = new Date(`${toYmd}T12:00:00`).getTime();
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function mondayOfWeekYmd(ymd: string): string {
  const base = new Date(`${ymd}T12:00:00`);
  const day = base.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  base.setDate(base.getDate() + offset);
  return formatYmd(base);
}

export function weekRangeYmd(anchorYmd: string): { from: string; to: string } {
  const from = mondayOfWeekYmd(anchorYmd);
  return { from, to: addDaysYmd(from, 6) };
}

export function localIsoFromDateAndTime(dateYmd: string, timeHm: string): string {
  return new Date(`${dateYmd}T${timeHm}:00-03:00`).toISOString();
}

export function addMinutesToIso(iso: string, minutes: number): string {
  const date = new Date(iso);
  date.setMinutes(date.getMinutes() + minutes);
  return date.toISOString();
}
