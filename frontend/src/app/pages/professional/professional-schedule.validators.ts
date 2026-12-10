import { ScheduleSlot } from '../../models/schedule';
import { validateOpeningHours } from '../institution/institution-schedule.validators';

export type ProfessionalScheduleError = 'invalid' | 'overlap' | 'outside' | null;

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function validateProfessionalSchedule(
  availability: ScheduleSlot[],
  openingHours: ScheduleSlot[],
): ProfessionalScheduleError {
  const scheduleError = validateOpeningHours(availability);
  if (scheduleError) {
    return scheduleError;
  }

  for (const slot of availability) {
    const start = toMinutes(slot.startTime);
    const end = toMinutes(slot.endTime);
    const fits = openingHours
      .filter((opening) => opening.dayOfWeek === slot.dayOfWeek)
      .some(
        (opening) =>
          start >= toMinutes(opening.startTime) && end <= toMinutes(opening.endTime),
      );

    if (!fits) {
      return 'outside';
    }
  }

  return null;
}
