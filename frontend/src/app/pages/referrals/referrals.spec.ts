import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { PatientService } from '../../services/patient.service';
import { ReferralService } from '../../services/referral.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { Referrals } from './referrals';

describe('Referrals', () => {
  let list: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    list = vi.fn().mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ReferralService,
          useValue: {
            list,
            deleteDraft: vi.fn(),
          },
        },
        {
          provide: PatientService,
          useValue: {
            getPatients: () => of({ items: [], page: 1, limit: 100, total: 0, totalPages: 0 }),
          },
        },
        { provide: ConfirmDialogService, useValue: { open: () => of(false) } },
        { provide: AppToastService, useValue: { show: vi.fn() } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
  });

  it('applies status, patient, priority and date filters', () => {
    const component = TestBed.runInInjectionContext(() => new Referrals());
    component.status = 'draft';
    component.patientId = 'patient-1';
    component.priority = 'urgent';
    component.fromDate = '2026-01-01';
    component.toDate = '2026-12-31';

    component.load();

    expect(list).toHaveBeenCalledWith({
      status: 'draft',
      patientId: 'patient-1',
      priority: 'urgent',
      fromDate: '2026-01-01',
      toDate: '2026-12-31',
    });
  });

  it('starts with a loaded empty state', () => {
    const component = TestBed.runInInjectionContext(() => new Referrals());
    component.ngOnInit();

    expect(component.isLoading).toBe(false);
    expect(component.referrals).toEqual([]);
  });
});
