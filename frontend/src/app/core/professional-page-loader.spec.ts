import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { Professional, ProfessionalListParams } from '../models/professional';
import { ProfessionalService } from '../services/professional.service';
import { listAllProfessionals } from './professional-page-loader';

function professional(id: string): Professional {
  return { id } as Professional;
}

describe('listAllProfessionals', () => {
  it('loads every page and preserves filters when there are more than 50 active professionals', () => {
    const calls: ProfessionalListParams[] = [];
    const service = {
      getProfessionals: (params: ProfessionalListParams) => {
        calls.push(params);
        const page = params.page ?? 1;
        return of({
          items: page === 1 ? [professional('pro-1')] : [professional('pro-51')],
          page,
          limit: 50,
          total: 51,
          totalPages: 2,
        });
      },
    } as Pick<ProfessionalService, 'getProfessionals'> as ProfessionalService;

    let result: Professional[] | undefined;
    listAllProfessionals(service, { active: true, specialtyId: 'spec-1' }).subscribe(
      (items) => (result = items),
    );

    expect(calls.map((params) => params.page)).toEqual([1, 2]);
    expect(calls.every((params) => params.active && params.specialtyId === 'spec-1')).toBe(true);
    expect(result?.map((item) => item.id)).toEqual(['pro-1', 'pro-51']);
  });
});
