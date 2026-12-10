import { APPOINTMENT_TIMEZONE } from './appointment-date';
import { Appointment, AppointmentStatus } from '../models/appointment';
import { ScheduleSlot } from '../models/schedule';

export interface MinuteInterval {
  startMinutes: number;
  endMinutes: number;
}

const BUSY_STATUSES: AppointmentStatus[] = ['pending', 'confirmed'];

export function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function dayOfWeekFromYmd(ymd: string): number {
  const day = new Date(`${ymd}T12:00:00`).getDay();
  return day === 0 ? 7 : day;
}

export function mergeMinuteIntervals(intervals: MinuteInterval[]): MinuteInterval[] {
  if (intervals.length === 0) {
    return [];
  }

  const sorted = [...intervals].sort((left, right) => left.startMinutes - right.startMinutes);
  const merged: MinuteInterval[] = [{ ...sorted[0] }];

  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index];
    const last = merged[merged.length - 1];

    if (current.startMinutes <= last.endMinutes) {
      last.endMinutes = Math.max(last.endMinutes, current.endMinutes);
      continue;
    }

    merged.push({ ...current });
  }

  return merged;
}

export function subtractMinuteIntervals(
  base: MinuteInterval[],
  toRemove: MinuteInterval[],
): MinuteInterval[] {
  let result = [...base];

  for (const blocker of toRemove) {
    const next: MinuteInterval[] = [];

    for (const window of result) {
      if (blocker.endMinutes <= window.startMinutes || blocker.startMinutes >= window.endMinutes) {
        next.push(window);
        continue;
      }

      if (blocker.startMinutes > window.startMinutes) {
        next.push({ startMinutes: window.startMinutes, endMinutes: blocker.startMinutes });
      }

      if (blocker.endMinutes < window.endMinutes) {
        next.push({ startMinutes: blocker.endMinutes, endMinutes: window.endMinutes });
      }
    }

    result = next;
  }

  return result;
}

export function availabilityIntervalsForDay(
  slots: ScheduleSlot[],
  dayOfWeek: number,
): MinuteInterval[] {
  const intervals = slots
    .filter((slot) => slot.dayOfWeek === dayOfWeek)
    .map((slot) => ({
      startMinutes: timeToMinutes(slot.startTime),
      endMinutes: timeToMinutes(slot.endTime),
    }));

  return mergeMinuteIntervals(intervals);
}

export function isoToMinutesInAppointmentTz(iso: string): number {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: APPOINTMENT_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date(iso));
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  return hour * 60 + minute;
}

export function busyIntervalsFromAppointments(
  appointments: Appointment[],
  excludeAppointmentId?: string,
): MinuteInterval[] {
  const intervals = appointments
    .filter((item) => BUSY_STATUSES.includes(item.status))
    .filter((item) => !excludeAppointmentId || item.id !== excludeAppointmentId)
    .map((item) => ({
      startMinutes: isoToMinutesInAppointmentTz(item.startsAt),
      endMinutes: isoToMinutesInAppointmentTz(item.endsAt),
    }));

  return mergeMinuteIntervals(intervals);
}

export function coerceDurationMinutes(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function bookableStartTimes(
  freeWindows: MinuteInterval[],
  durationMinutesInput: number,
  stepMinutes?: number,
): string[] {
  const durationMinutes = coerceDurationMinutes(durationMinutesInput);
  const step = coerceDurationMinutes(stepMinutes ?? durationMinutes);
  if (durationMinutes <= 0 || step <= 0) {
    return [];
  }

  const times: string[] = [];

  for (const window of freeWindows) {
    for (
      let start = window.startMinutes;
      start + durationMinutes <= window.endMinutes;
      start += step
    ) {
      times.push(minutesToTime(start));
    }
  }

  return times;
}

/** Horarios alineados a la grilla dentro de las ventanas de agenda (incluye ocupados). */
export function agendaStartTimesForDay(options: {
  availability: ScheduleSlot[];
  dateYmd: string;
  durationMinutes: number | string;
  stepMinutes: number;
}): string[] {
  const dayOfWeek = dayOfWeekFromYmd(options.dateYmd);
  const availability = availabilityIntervalsForDay(options.availability, dayOfWeek);
  return bookableStartTimes(
    availability,
    coerceDurationMinutes(options.durationMinutes),
    options.stepMinutes,
  );
}

export function dayScheduleFromContext(options: {
  availability: ScheduleSlot[];
  appointments: Appointment[];
  dateYmd: string;
  durationMinutes: number | string;
  excludeAppointmentId?: string;
}): {
  dayOfWeek: number;
  availability: MinuteInterval[];
  busy: MinuteInterval[];
  free: MinuteInterval[];
  bookableTimes: string[];
  range: MinuteInterval | null;
} {
  const dayOfWeek = dayOfWeekFromYmd(options.dateYmd);
  const availability = availabilityIntervalsForDay(options.availability, dayOfWeek);
  const appointmentsForDay = options.appointments.filter((item) => item.date === options.dateYmd);
  const busy = busyIntervalsFromAppointments(appointmentsForDay, options.excludeAppointmentId);
  const free = subtractMinuteIntervals(availability, busy);
  const durationMinutes = coerceDurationMinutes(options.durationMinutes);
  const bookableTimes = bookableStartTimes(free, durationMinutes);

  if (availability.length === 0) {
    return {
      dayOfWeek,
      availability,
      busy,
      free,
      bookableTimes,
      range: null,
    };
  }

  const rangeStart = Math.min(...availability.map((item) => item.startMinutes));
  const rangeEnd = Math.max(...availability.map((item) => item.endMinutes));

  return {
    dayOfWeek,
    availability,
    busy,
    free,
    bookableTimes,
    range: { startMinutes: rangeStart, endMinutes: rangeEnd },
  };
}

export function intervalPositionPercent(
  interval: MinuteInterval,
  range: MinuteInterval,
): { left: number; width: number } {
  const span = range.endMinutes - range.startMinutes;
  if (span <= 0) {
    return { left: 0, width: 0 };
  }

  const left = ((interval.startMinutes - range.startMinutes) / span) * 100;
  const width = ((interval.endMinutes - interval.startMinutes) / span) * 100;
  return { left, width };
}
