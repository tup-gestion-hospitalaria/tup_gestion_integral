import { forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { Professional, ProfessionalListParams } from '../models/professional';
import { ProfessionalService } from '../services/professional.service';

const PAGE_LIMIT = 50;

export function listAllProfessionals(
  service: ProfessionalService,
  params: ProfessionalListParams = {},
): Observable<Professional[]> {
  const limit = params.limit ?? PAGE_LIMIT;

  return service.getProfessionals({ ...params, page: 1, limit }).pipe(
    switchMap((firstPage) => {
      if (firstPage.totalPages <= 1) {
        return of(firstPage.items);
      }

      const rest: Observable<Professional[]>[] = [];
      for (let page = 2; page <= firstPage.totalPages; page += 1) {
        rest.push(
          service
            .getProfessionals({ ...params, page, limit })
            .pipe(map((response) => response.items)),
        );
      }

      return forkJoin(rest).pipe(
        map((pages) => {
          const unique = new Map<string, Professional>();
          for (const professional of [...firstPage.items, ...pages.flat()]) {
            unique.set(professional.id, professional);
          }
          return [...unique.values()];
        }),
      );
    }),
  );
}
