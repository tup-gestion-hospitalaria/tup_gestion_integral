import {
  bookableStartTimes,
  dayScheduleFromContext,
  mergeMinuteIntervals,
  subtractMinuteIntervals,
} from './appointment-availability';
import { Appointment } from '../models/appointment';

describe('appointment-availability', () => {
  it('merges overlapping availability windows', () => {
    const merged = mergeMinuteIntervals([
      { startMinutes: 480, endMinutes: 600 },
      { startMinutes: 570, endMinutes: 720 },
    ]);

    expect(merged).toEqual([{ startMinutes: 480, endMinutes: 720 }]);
  });

  it('subtracts busy intervals from availability', () => {
    const free = subtractMinuteIntervals(
      [{ startMinutes: 480, endMinutes: 720 }],
      [{ startMinutes: 540, endMinutes: 600 }],
    );

    expect(free).toEqual([
      { startMinutes: 480, endMinutes: 540 },
      { startMinutes: 600, endMinutes: 720 },
    ]);
  });

  it('lists bookable starts on the professional grid', () => {
    const times = bookableStartTimes([{ startMinutes: 480, endMinutes: 570 }], 30);
    expect(times).toEqual(['08:00', '08:30', '09:00']);
  });

  it('builds day schedule with free slots for a professional', () => {
    const schedule = dayScheduleFromContext({
      dateYmd: '2026-03-09',
      durationMinutes: 30,
      availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }],
      appointments: [
        {
          id: 'a1',
          status: 'confirmed',
          startsAt: '2026-03-09T12:00:00.000Z',
          endsAt: '2026-03-09T12:30:00.000Z',
        } as Appointment,
      ],
    });

    expect(schedule.bookableTimes.length).toBeGreaterThan(0);
    expect(schedule.range).toEqual({ startMinutes: 540, endMinutes: 720 });
  });

  it('ignores appointments on other calendar days when computing free slots', () => {
    const schedule = dayScheduleFromContext({
      dateYmd: '2026-03-16',
      durationMinutes: 30,
      availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }],
      appointments: [
        {
          id: 'a-other-day',
          status: 'confirmed',
          date: '2026-03-09',
          startsAt: '2026-03-09T12:00:00.000Z',
          endsAt: '2026-03-09T12:30:00.000Z',
        } as Appointment,
      ],
    });

    expect(schedule.bookableTimes).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00', '11:30']);
  });
});
