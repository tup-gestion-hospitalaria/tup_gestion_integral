import { dayScheduleFromContext } from './appointment-availability';
import { addDaysYmd } from './appointment-date';
import { APPOINTMENT_LOOKAHEAD_DAYS } from './appointment-lookahead';
import { Appointment } from '../models/appointment';
import { Professional } from '../models/professional';
import { professionalAppointmentDurationMinutes } from './professional-appointment-duration';

export type DayAgendaKind = 'no_agenda' | 'full' | 'has_free';

export function classifyDayAgenda(
  professionals: Professional[],
  appointmentsByProfessional: Map<string, Appointment[]>,
  dateYmd: string,
): DayAgendaKind {
  let hasAgenda = false;
  let hasFree = false;

  for (const professional of professionals) {
    const schedule = dayScheduleFromContext({
      availability: professional.availability,
      appointments: appointmentsByProfessional.get(professional.id) ?? [],
      dateYmd,
      durationMinutes: professionalAppointmentDurationMinutes(professional),
    });

    if (schedule.availability.length === 0) {
      continue;
    }

    hasAgenda = true;
    if (schedule.bookableTimes.length > 0) {
      hasFree = true;
      break;
    }
  }

  if (!hasAgenda) {
    return 'no_agenda';
  }
  return hasFree ? 'has_free' : 'full';
}

export function dayIsEligible(kind: DayAgendaKind, showFullDays: boolean): boolean {
  if (kind === 'no_agenda') {
    return false;
  }
  if (kind === 'has_free') {
    return true;
  }
  return showFullDays;
}

export function collectEligibleDays(options: {
  fromYmd: string;
  professionals: Professional[];
  appointmentsByProfessional: Map<string, Appointment[]>;
  showFullDays: boolean;
  maxCalendarDays?: number;
  maxEligibleDays: number;
  startAfterYmd?: string | null;
}): { days: string[]; lastScannedYmd: string; reachedLookaheadEnd: boolean } {
  const maxCalendar = options.maxCalendarDays ?? APPOINTMENT_LOOKAHEAD_DAYS;
  const endYmd = addDaysYmd(options.fromYmd, maxCalendar - 1);

  let cursor =
    options.startAfterYmd != null ? addDaysYmd(options.startAfterYmd, 1) : options.fromYmd;
  const days: string[] = [];
  let lastScannedYmd = options.startAfterYmd ?? addDaysYmd(options.fromYmd, -1);

  while (days.length < options.maxEligibleDays && cursor <= endYmd) {
    lastScannedYmd = cursor;
    const kind = classifyDayAgenda(
      options.professionals,
      options.appointmentsByProfessional,
      cursor,
    );
    if (dayIsEligible(kind, options.showFullDays)) {
      days.push(cursor);
    }
    cursor = addDaysYmd(cursor, 1);
  }

  const reachedLookaheadEnd = cursor > endYmd && days.length < options.maxEligibleDays;

  return { days, lastScannedYmd, reachedLookaheadEnd };
}

export function canLoadMoreEligibleDays(options: {
  fromYmd: string;
  lastScannedYmd: string;
  professionals: Professional[];
  appointmentsByProfessional: Map<string, Appointment[]>;
  showFullDays: boolean;
  maxCalendarDays?: number;
}): boolean {
  const maxCalendar = options.maxCalendarDays ?? APPOINTMENT_LOOKAHEAD_DAYS;
  const endYmd = addDaysYmd(options.fromYmd, maxCalendar - 1);
  if (options.lastScannedYmd >= endYmd) {
    return false;
  }

  let cursor = addDaysYmd(options.lastScannedYmd, 1);
  while (cursor <= endYmd) {
    const kind = classifyDayAgenda(
      options.professionals,
      options.appointmentsByProfessional,
      cursor,
    );
    if (dayIsEligible(kind, options.showFullDays)) {
      return true;
    }
    cursor = addDaysYmd(cursor, 1);
  }

  return false;
}
