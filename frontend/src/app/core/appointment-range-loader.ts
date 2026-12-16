import { forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { addDaysYmd } from './appointment-date';
import { APPOINTMENT_LOOKAHEAD_DAYS } from './appointment-lookahead';
import { Appointment, AppointmentListParams } from '../models/appointment';
import { AppointmentService } from '../services/appointment.service';

const MAX_RANGE_DAYS = 31;
const PAGE_LIMIT = 50;

export function dateRangeChunks(fromYmd: string, toYmd: string): { from: string; to: string }[] {
  const chunks: { from: string; to: string }[] = [];
  let cursor = fromYmd;

  while (cursor <= toYmd) {
    const chunkEnd = addDaysYmd(cursor, MAX_RANGE_DAYS - 1);
    const to = chunkEnd < toYmd ? chunkEnd : toYmd;
    chunks.push({ from: cursor, to });
    cursor = addDaysYmd(to, 1);
  }

  return chunks;
}

function emptyMapForProfessionals(professionalIds: string[]): Map<string, Appointment[]> {
  const mapByPro = new Map<string, Appointment[]>();
  for (const professionalId of professionalIds) {
    mapByPro.set(professionalId, []);
  }
  return mapByPro;
}

function groupByProfessional(
  professionalIds: string[],
  items: Appointment[],
): Map<string, Appointment[]> {
  const wanted = new Set(professionalIds);
  const mapByPro = emptyMapForProfessionals(professionalIds);
  const seen = new Set<string>();

  for (const item of items) {
    if (!wanted.has(item.professionalId) || seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    mapByPro.get(item.professionalId)!.push(item);
  }

  return mapByPro;
}

export function listAllAppointments(
  service: AppointmentService,
  params: AppointmentListParams,
): Observable<Appointment[]> {
  const limit = params.limit ?? PAGE_LIMIT;

  return service.list({ ...params, page: 1, limit }).pipe(
    switchMap((firstPage) => {
      if (firstPage.totalPages <= 1) {
        return of(firstPage.items);
      }
      const rest: Observable<Appointment[]>[] = [];
      for (let page = 2; page <= firstPage.totalPages; page += 1) {
        rest.push(service.list({ ...params, page, limit }).pipe(map((response) => response.items)));
      }
      return forkJoin(rest).pipe(
        map((pages) => {
          const unique = new Map<string, Appointment>();
          for (const item of [...firstPage.items, ...pages.flat()]) {
            if (!unique.has(item.id)) {
              unique.set(item.id, item);
            }
          }
          return [...unique.values()];
        }),
      );
    }),
  );
}

function listAllPages(
  service: AppointmentService,
  from: string,
  to: string,
  professionalId?: string,
): Observable<Appointment[]> {
  return listAllAppointments(service, {
    from,
    to,
    limit: PAGE_LIMIT,
    ...(professionalId ? { professionalId } : {}),
  });
}

function loadChunks(
  service: AppointmentService,
  chunks: { from: string; to: string }[],
  professionalId?: string,
): Observable<Appointment[]> {
  if (chunks.length === 0) {
    return of([]);
  }

  return forkJoin(
    chunks.map((chunk) => listAllPages(service, chunk.from, chunk.to, professionalId)),
  ).pipe(map((results) => results.flat()));
}

export function loadAppointmentsByProfessional(
  service: AppointmentService,
  professionalIds: string[],
  fromYmd: string,
  lookaheadDays: number = APPOINTMENT_LOOKAHEAD_DAYS,
): Observable<Map<string, Appointment[]>> {
  if (professionalIds.length === 0) {
    return of(new Map());
  }

  const toYmd = addDaysYmd(fromYmd, lookaheadDays - 1);
  const chunks = dateRangeChunks(fromYmd, toYmd);

  if (professionalIds.length === 1) {
    return loadChunks(service, chunks, professionalIds[0]).pipe(
      map((items) => groupByProfessional(professionalIds, items)),
    );
  }

  return loadChunks(service, chunks).pipe(
    map((items) => groupByProfessional(professionalIds, items)),
  );
}

export function mergeAppointmentsByProfessional(
  base: Map<string, Appointment[]>,
  extension: Map<string, Appointment[]>,
): Map<string, Appointment[]> {
  const merged = new Map<string, Appointment[]>();

  for (const [professionalId, items] of base.entries()) {
    merged.set(professionalId, [...items]);
  }

  for (const [professionalId, items] of extension.entries()) {
    const bucket = merged.get(professionalId) ?? [];
    const seen = new Set(bucket.map((item) => item.id));
    for (const item of items) {
      if (seen.has(item.id)) {
        continue;
      }
      seen.add(item.id);
      bucket.push(item);
    }
    merged.set(professionalId, bucket);
  }

  return merged;
}
