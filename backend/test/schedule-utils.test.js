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

test('acepta los límites exactos de apertura y cierre', () => {
  const openingHours = [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }];
  const result = validateSlotsWithinOpeningHours(
    [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
    openingHours
  );

  assert.equal(result.ok, true);
});

test('rechaza días cerrados, pausas institucionales y rangos invertidos', () => {
  const openingHours = [
    { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 1, startTime: '14:00', endTime: '18:00' }
  ];

  assert.equal(
    validateSlotsWithinOpeningHours(
      [{ dayOfWeek: 2, startTime: '09:00', endTime: '10:00' }],
      openingHours
    ).ok,
    false
  );
  assert.equal(
    validateSlotsWithinOpeningHours(
      [{ dayOfWeek: 1, startTime: '11:00', endTime: '15:00' }],
      openingHours
    ).ok,
    false
  );
  assert.equal(
    validateSlotsWithinOpeningHours(
      [{ dayOfWeek: 1, startTime: '10:00', endTime: '09:00' }],
      openingHours
    ).ok,
    false
  );
});
