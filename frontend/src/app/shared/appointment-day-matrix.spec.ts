import { describe, expect, it } from 'vitest';

import { Appointment } from '../models/appointment';
import { Professional } from '../models/professional';
import { appointmentMatrixColumnTimes } from './appointment-day-matrix';

const dateYmd = '2026-12-15';

function professional(
  id: string,
  startTime: string,
  endTime: string,
  appointmentDurationMinutes: number,
): Professional {
  return {
    id,
    availability: [{ dayOfWeek: 2, startTime, endTime }],
    appointmentDurationMinutes,
  } as Professional;
}

function appointment(overrides: Partial<Appointment>): Appointment {
  return {
    id: 'a1',
    institutionId: 'inst-1',
    professionalId: 'pro-30',
    specialtyId: 'spec-1',
    patientId: 'patient-1',
    startsAt: '2026-12-15T11:30:00.000Z',
    endsAt: '2026-12-15T12:00:00.000Z',
    date: dateYmd,
    status: 'confirmed',
    reason: null,
    notes: null,
    version: 1,
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    ...overrides,
  };
}

describe('appointmentMatrixColumnTimes', () => {
  it('shows only bookable starts and occupied starts for mixed professional durations', () => {
    const professionals = [
      professional('pro-30', '08:00', '10:00', 30),
      professional('pro-45', '09:00', '10:30', 45),
    ];
    const appointments = new Map<string, Appointment[]>([
      ['pro-30', [appointment({})]],
      ['pro-45', []],
    ]);

    expect(appointmentMatrixColumnTimes(professionals, appointments, dateYmd)).toEqual([
      '08:00',
      '08:30',
      '09:00',
      '09:30',
      '09:45',
    ]);
  });

  it('does not keep a cancelled appointment as a phantom occupied column', () => {
    const professionals = [professional('pro-30', '08:00', '09:00', 30)];
    const appointments = new Map<string, Appointment[]>([
      ['pro-30', [appointment({ status: 'cancelled' })]],
    ]);

    expect(appointmentMatrixColumnTimes(professionals, appointments, dateYmd)).toEqual([
      '08:00',
      '08:30',
    ]);
  });
});
