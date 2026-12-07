import { ActivatedRoute, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { Patient } from '../../models/patient';
import { PatientService } from '../../services/patient.service';
import { ReferralService } from '../../services/referral.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { TranslateService } from '@ngx-translate/core';
import { PatientDetail } from './patient-detail';

describe('PatientDetail', () => {
  const patient: Patient = {
    id: 'p-1',
    fullName: 'Ana',
    lastName: 'Pérez',
    documentNumber: '30123456',
    birthDate: '15-03-1990',
    email: 'ana@example.com',
    phone: '',
    contactPreference: '',
    contactHours: '',
    city: 'La Plata',
    country: 'Argentina',
    privateCare: true,
    insuranceName: '',
    affiliateNumber: '',
    plan: '',
    picture: '',
    active: true,
    version: 3,
  };

  function setup(profileRole: 'user' | 'admin') {
    const deactivatePatient = vi.fn().mockReturnValue(of(null));
    const confirmPatientDeactivate = vi.fn().mockReturnValue(of(true));

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'p-1' } } },
        },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: PatientService,
          useValue: {
            getPatient: vi.fn().mockReturnValue(of(patient)),
            deactivatePatient,
          },
        },
        { provide: ReferralService, useValue: { list: vi.fn().mockReturnValue(of([])) } },
        {
          provide: UserService,
          useValue: {
            getMe: () =>
              of({
                uid: profileRole === 'admin' ? 'admin-1' : 'user-1',
                email: `${profileRole}@example.com`,
                displayName: profileRole,
                photoUrl: null,
                role: profileRole,
                status: 'approved',
                active: true,
              }),
          },
        },
        { provide: ConfirmDialogService, useValue: { confirmPatientDeactivate } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        { provide: AppToastService, useValue: { show: vi.fn() } },
      ],
    });

    const component = TestBed.runInInjectionContext(() => new PatientDetail());
    component.ngOnInit();

    return { component, deactivatePatient, confirmPatientDeactivate };
  }

  it('does not grant admin actions to regular users', () => {
    const { component } = setup('user');
    expect(component.isAdmin).toBe(false);
  });

  it('allows admins to deactivate after confirmation with version', () => {
    const { component, deactivatePatient, confirmPatientDeactivate } = setup('admin');
    expect(component.isAdmin).toBe(true);

    component.deactivatePatient();

    expect(confirmPatientDeactivate).toHaveBeenCalled();
    expect(deactivatePatient).toHaveBeenCalledWith('p-1', 3);
  });
});
