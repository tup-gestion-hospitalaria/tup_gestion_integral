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

  it('retries an incomplete deduplicated snapshot until unique records match total', () => {
    const calls: AppointmentListParams[] = [];
    let attempt = -1;
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        const pageNumber = params.page ?? 1;
        if (pageNumber === 1) attempt += 1;
        const pages: Record<number, Appointment[]> =
          attempt === 0
            ? {
                1: [appointment({ id: 'a1' }), appointment({ id: 'a2' })],
                2: [appointment({ id: 'a2' }), appointment({ id: 'a3' })],
                3: [appointment({ id: 'a4' })],
              }
            : {
                1: [appointment({ id: 'a1' }), appointment({ id: 'a2' })],
                2: [appointment({ id: 'a3' }), appointment({ id: 'a4' })],
                3: [appointment({ id: 'a5' })],
              };
        return of({
          items: pages[pageNumber],
          page: pageNumber,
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

    expect(calls.map((params) => params.page)).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3]);
    expect(calls.every((params) => params.status === 'confirmed')).toBe(true);
    expect(result?.map((item) => item.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
  });

  it('fails without partial results when unique records never match total', () => {
    const calls: AppointmentListParams[] = [];
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        const pageNumber = params.page ?? 1;
        const pages: Record<number, Appointment[]> = {
          1: [appointment({ id: 'a1' }), appointment({ id: 'a2' })],
          2: [appointment({ id: 'a2' }), appointment({ id: 'a3' })],
          3: [appointment({ id: 'a4' })],
        };
        return of({
          items: pages[pageNumber],
          page: pageNumber,
          limit: 2,
          total: 5,
          totalPages: 3,
        });
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let received: Appointment[] | undefined;
    let receivedError: unknown;
    listAllAppointments(service, {
      from: '2026-12-09',
      to: '2026-12-09',
      limit: 2,
    }).subscribe({
      next: (items) => (received = items),
      error: (error) => (receivedError = error),
    });

    expect(calls.map((params) => params.page)).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3]);
    expect(received).toBeUndefined();
    expect(receivedError).toBeInstanceOf(Error);
  });

  it('retries the complete range when a deletion shifts an item into an already loaded page', () => {
    const calls: AppointmentListParams[] = [];
    let attempt = -1;
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        const pageNumber = params.page ?? 1;
        if (pageNumber === 1) attempt += 1;
        const unstable = attempt === 0;
        const items =
          pageNumber === 1
            ? unstable
              ? [appointment({ id: 'a1' }), appointment({ id: 'a2' })]
              : [appointment({ id: 'a1' }), appointment({ id: 'a3' })]
            : [appointment({ id: 'a4' })];
        return of({ items, page: pageNumber, limit: 2, total: 3, totalPages: 2 });
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let result: Appointment[] | undefined;
    listAllAppointments(service, { from: '2026-12-09', to: '2026-12-09', limit: 2 }).subscribe(
      (items) => (result = items),
    );

    expect(calls.map((params) => params.page)).toEqual([1, 2, 1, 2, 1, 2]);
    expect(result?.map((item) => item.id)).toEqual(['a1', 'a3', 'a4']);
  });

  it('retries when an insertion creates a new page after the first response', () => {
    const calls: AppointmentListParams[] = [];
    let attempt = -1;
    const service = {
      list: (params: AppointmentListParams) => {
        calls.push(params);
        const pageNumber = params.page ?? 1;
        if (pageNumber === 1) attempt += 1;
        const unstable = attempt === 0;
        const pages = unstable
          ? {
              1: [appointment({ id: 'a1' }), appointment({ id: 'a2' })],
              2: [appointment({ id: 'a2' }), appointment({ id: 'a3' })],
            }
          : {
              1: [appointment({ id: 'new' }), appointment({ id: 'a1' })],
              2: [appointment({ id: 'a2' }), appointment({ id: 'a3' })],
              3: [appointment({ id: 'a4' })],
            };
        return of({
          items: pages[pageNumber as keyof typeof pages] ?? [],
          page: pageNumber,
          limit: 2,
          total: unstable ? 4 : 5,
          totalPages: unstable ? 2 : 3,
        });
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let result: Appointment[] | undefined;
    listAllAppointments(service, { from: '2026-12-09', to: '2026-12-09', limit: 2 }).subscribe(
      (items) => (result = items),
    );

    expect(calls.map((params) => params.page)).toEqual([1, 2, 1, 2, 3, 1, 2, 3]);
    expect(result?.map((item) => item.id)).toEqual(['new', 'a1', 'a2', 'a3', 'a4']);
  });

  it('retries when a concurrent modification changes an appointment version', () => {
    let attempt = -1;
    const service = {
      list: (params: AppointmentListParams) => {
        const pageNumber = params.page ?? 1;
        if (pageNumber === 1) attempt += 1;
        const version = attempt === 0 ? 1 : 2;
        const items =
          pageNumber === 1
            ? [appointment({ id: 'a1', version }), appointment({ id: 'a2' })]
            : [appointment({ id: 'a3' })];
        return of({ items, page: pageNumber, limit: 2, total: 3, totalPages: 2 });
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let result: Appointment[] | undefined;
    listAllAppointments(service, { from: '2026-12-09', to: '2026-12-09', limit: 2 }).subscribe(
      (items) => (result = items),
    );

    expect(attempt).toBe(2);
    expect(result?.find((item) => item.id === 'a1')?.version).toBe(2);
  });

  it('fails instead of returning a partial list when every snapshot keeps changing', () => {
    let attempt = -1;
    const service = {
      list: (params: AppointmentListParams) => {
        const pageNumber = params.page ?? 1;
        if (pageNumber === 1) attempt += 1;
        const items =
          pageNumber === 1
            ? [appointment({ id: 'a1', version: attempt + 1 }), appointment({ id: 'a2' })]
            : [appointment({ id: 'a3' })];
        return of({ items, page: pageNumber, limit: 2, total: 3, totalPages: 2 });
      },
    } as Pick<AppointmentService, 'list'> as AppointmentService;

    let received: Appointment[] | undefined;
    let receivedError: unknown;
    listAllAppointments(service, { from: '2026-12-09', to: '2026-12-09', limit: 2 }).subscribe({
      next: (items) => (received = items),
      error: (error) => (receivedError = error),
    });

    expect(attempt).toBe(2);
    expect(received).toBeUndefined();
    expect(receivedError).toBeInstanceOf(Error);
  });
});
