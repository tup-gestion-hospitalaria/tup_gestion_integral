import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeScheduleSlots } from '../src/schedule-utils.js';

test('permite múltiples franjas contiguas y días sin atención', () => {
  assert.equal(normalizeScheduleSlots([]).ok, true);
  assert.equal(
    normalizeScheduleSlots([
      { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
      { dayOfWeek: 1, startTime: '12:00', endTime: '16:00' },
      { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' }
    ]).ok,
    true
  );
});

test('rechaza horas inválidas, cierre anterior y solapamientos', () => {
  for (const slots of [
    null,
    'lunes 08:00-12:00',
    [{ dayOfWeek: 0, startTime: '08:00', endTime: '12:00' }],
    [{ dayOfWeek: '1', startTime: '08:00', endTime: '12:00' }],
    [{ dayOfWeek: 1, startTime: 800, endTime: '12:00' }],
    [{ dayOfWeek: 1, startTime: '08:00', endTime: 1200 }],
    [{ dayOfWeek: 1, startTime: '25:00', endTime: '26:00' }],
    [{ dayOfWeek: 1, startTime: '12:00', endTime: '08:00' }],
    [
      { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
      { dayOfWeek: 2, startTime: '11:00', endTime: '13:00' }
    ]
  ]) {
    assert.equal(normalizeScheduleSlots(slots).ok, false);
  }
});
