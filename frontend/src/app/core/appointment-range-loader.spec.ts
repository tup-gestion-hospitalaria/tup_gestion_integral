import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { Appointment, AppointmentListPage, AppointmentListParams } from '../models/appointment';
import { AppointmentService } from '../services/appointment.service';
import {
  dateRangeChunks,
  listAllAppointments,
  loadAppointmentsByProfessional,
} from './appointment-range-loader';

function page(items: Appointment[], totalPages = 1): AppointmentListPage {
  return { items, page: 1, limit: 50, total: items.length, totalPages };
}

function appointment(overrides: Partial<Appointment>): Appointment {
  return {
    id: 'a1',
    institutionId: 'inst-1',
    professionalId: 'pro-1',
    specialtyId: 'specialty-1',
    patientId: 'p1',
    startsAt: '2026-12-09T12:00:00.000Z',
    endsAt: '2026-12-09T12:30:00.000Z',
    date: '2026-12-09',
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

describe('appointment-range-loader', () => {
  it('splits ranges longer than 31 days into chunks', () => {
    expect(dateRangeChunks('2026-12-09', '2027-02-06')).toEqual([
      { from: '2026-12-09', to: '2027-01-08' },
      { from: '2027-01-09', to: '2027-02-06' },
    ]);
  });

  it('loads several professionals with one request per date chunk', () => {
    const calls: AppointmentListParams[] = [];
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        return of(
          page([
            appointment({ id: 'a-pro-1', professionalId: 'pro-1' }),
            appointment({ id: 'a-pro-2', professionalId: 'pro-2' }),
          ]),
        );
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let result: Map<string, Appointment[]> | undefined;
    loadAppointmentsByProfessional(service, ['pro-1', 'pro-2'], '2026-12-09', 60).subscribe(
      (value) => {
        result = value;
      },
    );

    expect(calls).toEqual([
      { from: '2026-12-09', to: '2027-01-08', page: 1, limit: 50 },
      { from: '2027-01-09', to: '2027-02-06', page: 1, limit: 50 },
    ]);
    expect(result?.get('pro-1')?.map((item) => item.id)).toEqual(['a-pro-1']);
    expect(result?.get('pro-2')?.map((item) => item.id)).toEqual(['a-pro-2']);
  });

  it('keeps a single professional filtered on the server', () => {
    const calls: AppointmentListParams[] = [];
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        return of(page([]));
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    loadAppointmentsByProfessional(service, ['pro-seed-1'], '2026-12-09', 31).subscribe();

    expect(calls).toEqual([
      {
        from: '2026-12-09',
        to: '2027-01-08',
        page: 1,
        limit: 50,
        professionalId: 'pro-seed-1',
      },
    ]);
  });

  it('loads every page once and removes records repeated by offset pagination', () => {
    const calls: AppointmentListParams[] = [];
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        const pages: Record<number, Appointment[]> = {
          1: [appointment({ id: 'a1' }), appointment({ id: 'a2' })],
          2: [appointment({ id: 'a2' }), appointment({ id: 'a3' })],
          3: [appointment({ id: 'a4' })],
        };
        return of({
          items: pages[params.page ?? 1],
          page: params.page ?? 1,
          limit: 2,
          total: 5,
          totalPages: 3,
        });
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let result: Appointment[] | undefined;
    listAllAppointments(service, {
      from: '2026-12-09',
      to: '2026-12-09',
      status: 'confirmed',
      limit: 2,
    }).subscribe((items) => (result = items));

    expect(calls.map((params) => params.page)).toEqual([1, 2, 3]);
    expect(calls.every((params) => params.status === 'confirmed')).toBe(true);
    expect(result?.map((item) => item.id)).toEqual(['a1', 'a2', 'a3', 'a4']);
  });
});
