export const APPOINTMENT_TIMEZONE = 'America/Argentina/Buenos_Aires';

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
