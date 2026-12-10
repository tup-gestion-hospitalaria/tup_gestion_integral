import { describe, expect, it } from 'vitest';

import { validateProfessionalSchedule } from './professional-schedule.validators';

const openingHours = [
  { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
  { dayOfWeek: 1, startTime: '14:00', endTime: '18:00' },
];

describe('validateProfessionalSchedule', () => {
  it('accepts exact opening and closing boundaries', () => {
    expect(
      validateProfessionalSchedule(
        [{ dayOfWeek: 1, startTime: '08:00', endTime: '12:00' }],
        openingHours,
      ),
    ).toBeNull();
  });

  it('rejects closed days and ranges spanning an institutional closure', () => {
    expect(
      validateProfessionalSchedule(
        [{ dayOfWeek: 2, startTime: '09:00', endTime: '10:00' }],
        openingHours,
      ),
    ).toBe('outside');
    expect(
      validateProfessionalSchedule(
        [{ dayOfWeek: 1, startTime: '11:00', endTime: '15:00' }],
        openingHours,
      ),
    ).toBe('outside');
  });

  it('rejects invalid and overlapping professional ranges', () => {
    expect(
      validateProfessionalSchedule(
        [{ dayOfWeek: 1, startTime: '10:00', endTime: '10:00' }],
        openingHours,
      ),
    ).toBe('invalid');
    expect(
      validateProfessionalSchedule(
        [
          { dayOfWeek: 1, startTime: '08:00', endTime: '10:00' },
          { dayOfWeek: 1, startTime: '09:00', endTime: '11:00' },
        ],
        openingHours,
      ),
    ).toBe('overlap');
  });
});
