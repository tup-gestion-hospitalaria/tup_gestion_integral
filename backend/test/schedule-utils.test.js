import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  normalizeScheduleSlots,
  validateSlotsWithinOpeningHours
} from '../src/schedule-utils.js';

test('permite franjas contiguas sin solaparse', () => {
  const result = normalizeScheduleSlots([
    { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 1, startTime: '12:00', endTime: '16:00' }
  ]);

  assert.equal(result.ok, true);
});

test('rechaza franjas solapadas', () => {
  const result = normalizeScheduleSlots([
    { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 2, startTime: '11:00', endTime: '13:00' }
  ]);

  assert.equal(result.ok, false);
});

test('valida que la disponibilidad quede dentro del horario institucional', () => {
  const openingHours = [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }];
  const valid = validateSlotsWithinOpeningHours(
    [{ dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }],
    openingHours
  );
  const invalid = validateSlotsWithinOpeningHours(
    [{ dayOfWeek: 1, startTime: '07:00', endTime: '09:00' }],
    openingHours
  );

  assert.equal(valid.ok, true);
  assert.equal(invalid.ok, false);
});