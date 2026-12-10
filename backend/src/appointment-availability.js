import { normalizeScheduleSlot } from './schedule-utils.js';
import { intervalsOverlap } from './appointment-datetime.js';
import { resolveProfessionalAppointmentDurationMinutes } from './professional-appointment-duration.js';

export const BUSY_APPOINTMENT_STATUSES = ['pending', 'confirmed'];

export function mergeContiguousDaySlots(slotsForDay) {
  if (slotsForDay.length === 0) {
    return [];
  }

  const sorted = [...slotsForDay].sort((a, b) => a.startMinutes - b.startMinutes);
  const merged = [{ startMinutes: sorted[0].startMinutes, endMinutes: sorted[0].endMinutes }];

  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index];
    const last = merged[merged.length - 1];

    if (current.startMinutes <= last.endMinutes) {
      last.endMinutes = Math.max(last.endMinutes, current.endMinutes);
      continue;
    }

    merged.push({
      startMinutes: current.startMinutes,
      endMinutes: current.endMinutes
    });
  }

  return merged;
}

export function appointmentFitsAvailability({ dayOfWeek, startMinutes, endMinutes }, availability) {
  const daySlots = (availability ?? [])
    .map((slot) => normalizeScheduleSlot(slot))
    .filter((slot) => slot && slot.dayOfWeek === dayOfWeek);

  if (daySlots.length === 0) {
    return false;
  }

  const merged = mergeContiguousDaySlots(daySlots);
  return merged.some(
    (window) => startMinutes >= window.startMinutes && endMinutes <= window.endMinutes
  );
}

export function findAppointmentConflict(
  candidates,
  interval,
  { excludeId = null, field = 'professionalId' } = {}
) {
  for (const candidate of candidates) {
    if (excludeId && candidate.id === excludeId) {
      continue;
    }

    if (!BUSY_APPOINTMENT_STATUSES.includes(candidate.status)) {
      continue;
    }

    const otherStart = candidate.startMinutes;
    const otherEnd = candidate.endMinutes;

    if (
      otherStart === undefined ||
      otherEnd === undefined ||
      !candidate.startsAt ||
      !candidate.endsAt
    ) {
      continue;
    }

    if (
      intervalsOverlap(interval.startMinutes, interval.endMinutes, otherStart, otherEnd)
    ) {
      return field === 'patientId' ? 'PATIENT_BUSY' : 'PROFESSIONAL_BUSY';
    }
  }

  return null;
}

export function appointmentStartAlignedToGrid(interval, availability, durationMinutes) {
  const daySlots = (availability ?? [])
    .map((slot) => normalizeScheduleSlot(slot))
    .filter((slot) => slot && slot.dayOfWeek === interval.dayOfWeek);

  const merged = mergeContiguousDaySlots(daySlots);

  for (const window of merged) {
    if (interval.startMinutes < window.startMinutes || interval.endMinutes > window.endMinutes) {
      continue;
    }

    const offset = interval.startMinutes - window.startMinutes;
    return offset % durationMinutes === 0;
  }

  return false;
}

export function assertProfessionalAppointmentInterval(
  interval,
  professional,
  { overbooking = false } = {}
) {
  const durationMinutes = resolveProfessionalAppointmentDurationMinutes(professional);
  const actualDuration = interval.endMinutes - interval.startMinutes;

  if (actualDuration !== durationMinutes) {
    return {
      ok: false,
      message: `Cada turno de este profesional dura ${durationMinutes} minutos.`,
      code: 'APPOINTMENT_DURATION_MISMATCH'
    };
  }

  if (
    !overbooking &&
    !appointmentStartAlignedToGrid(interval, professional.availability, durationMinutes)
  ) {
    return {
      ok: false,
      message: 'El horario no coincide con la grilla de turnos del profesional.',
      code: 'APPOINTMENT_SLOT_NOT_ALIGNED'
    };
  }

  return { ok: true };
}

export function attachIntervalFields(appointment, interval) {
  return {
    ...appointment,
    startsAt: interval.startsAt,
    endsAt: interval.endsAt,
    date: interval.date,
    dayOfWeek: interval.dayOfWeek,
    startMinutes: interval.startMinutes,
    endMinutes: interval.endMinutes
  };
}