import { ScheduleSlot } from '../../models/schedule';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export type OpeningHoursError = 'invalid' | 'overlap' | null;

export function validateOpeningHours(slots: ScheduleSlot[]): OpeningHoursError {
  const normalized = [];

  for (const slot of slots) {
    if (
      !Number.isInteger(slot.dayOfWeek) ||
      slot.dayOfWeek < 1 ||
      slot.dayOfWeek > 7 ||
      !TIME_PATTERN.test(slot.startTime) ||
      !TIME_PATTERN.test(slot.endTime) ||
      toMinutes(slot.startTime) >= toMinutes(slot.endTime)
    ) {
      return 'invalid';
    }

    normalized.push({
      ...slot,
      startMinutes: toMinutes(slot.startTime),
      endMinutes: toMinutes(slot.endTime),
    });
  }

  for (let day = 1; day <= 7; day += 1) {
    const daySlots = normalized
      .filter((slot) => slot.dayOfWeek === day)
      .sort((left, right) => left.startMinutes - right.startMinutes);

    for (let index = 1; index < daySlots.length; index += 1) {
      if (daySlots[index].startMinutes < daySlots[index - 1].endMinutes) {
        return 'overlap';
      }
    }
  }

  return null;
}
