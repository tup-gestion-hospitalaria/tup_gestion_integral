import { ActivatedRoute, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { Patient } from '../../models/patient';
import { PatientService } from '../../services/patient.service';
import { ReferralService } from '../../services/referral.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { provideTranslateService } from '@ngx-translate/core';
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

  function setup(
    profileRole: 'user' | 'admin' | 'administrative' | 'professional',
    render = false,
    currentPatient: Patient = patient,
  ) {
    const deactivatePatient = vi.fn().mockReturnValue(of(null));
    const restorePatient = vi.fn().mockReturnValue(of({ ...currentPatient, active: true }));
    const confirmPatientDeactivate = vi.fn().mockReturnValue(of(true));
    const confirmOpen = vi.fn().mockReturnValue(of(true));
    const getPatient = vi.fn().mockReturnValue(of(currentPatient));

    TestBed.configureTestingModule({
      imports: [PatientDetail],
      providers: [
        provideTranslateService(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'p-1' } } },
        },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: PatientService,
          useValue: {
            getPatient,
            deactivatePatient,
            restorePatient,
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
        {
          provide: ConfirmDialogService,
          useValue: { confirmPatientDeactivate, open: confirmOpen },
        },
        { provide: AppToastService, useValue: { show: vi.fn() } },
      ],
    });

    const fixture = render ? TestBed.createComponent(PatientDetail) : null;
    const component = fixture
      ? fixture.componentInstance
      : TestBed.runInInjectionContext(() => new PatientDetail());
    if (fixture) fixture.detectChanges();
    else component.ngOnInit();

    return {
      component,
      fixture,
      deactivatePatient,
      restorePatient,
      confirmPatientDeactivate,
      confirmOpen,
      getPatient,
    };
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

  it.each(['admin', 'administrative'] as const)('renderiza editar y desactivar para %s', (role) => {
    const { fixture } = setup(role, true);
    const actionTexts = [...fixture!.nativeElement.querySelectorAll('.ficha-bar button')].map(
      (button: Element) => button.textContent?.trim(),
    );

    expect(actionTexts).toContain('PATIENT.EDIT');
    expect(actionTexts).toContain('PATIENT.DEACTIVATE');
  });

  it.each(['professional', 'user'] as const)(
    'oculta editar y desactivar para %s y mantiene derivar',
    (role) => {
      const { fixture } = setup(role, true);
      const actionTexts = [...fixture!.nativeElement.querySelectorAll('.ficha-bar button')].map(
        (button: Element) => button.textContent?.trim(),
      );

      expect(actionTexts).toEqual(['ITEMS.REFER']);
    },
  );

  it('restores an inactive patient and requests deleted records for admins', () => {
    const inactive = { ...patient, active: false, version: 4 };
    const { component, restorePatient, confirmOpen, getPatient } = setup('admin', false, inactive);

    expect(getPatient).toHaveBeenCalledWith('p-1', { includeDeleted: true });
    component.restorePatient();

    expect(confirmOpen).toHaveBeenCalled();
    expect(restorePatient).toHaveBeenCalledWith('p-1', 4);
    expect(component.patient?.active).toBe(true);
  });
});
