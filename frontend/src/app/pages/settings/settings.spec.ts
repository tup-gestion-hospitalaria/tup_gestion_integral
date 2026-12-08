import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import {
  DAYS_OF_WEEK,
  InstitutionSchedule,
  InstitutionSettings,
} from '../../models/institution-settings';
import { AuthService } from '../../services/auth.service';
import { InstitutionSettingsService } from '../../services/institution-settings.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { Settings } from './settings';

function createSchedule(): InstitutionSchedule {
  return DAYS_OF_WEEK.reduce((acc, day) => {
    acc[day] = { enabled: false, slots: [] };
    return acc;
  }, {} as InstitutionSchedule);
}

describe('Settings', () => {
  const initialSettings: InstitutionSettings = {
    id: 'default',
    name: 'Hospital Central',
    address: 'Av. San Martín 1250',
    phone: '+54 11 4555-1234',
    email: 'contacto@hospital.gob.ar',
    schedule: {
      ...createSchedule(),
      monday: { enabled: true, slots: [{ open: '08:00', close: '16:00' }] },
    },
    configured: true,
    updatedAt: '2026-12-07T19:00:00.000Z',
    updatedBy: 'admin-1',
  };

  let authService: {
    user: object | null;
    accountProfile: { role: 'admin' | 'user' | null; status: string } | null;
    isAdmin: () => boolean;
    isApproved: () => boolean;
    logout: ReturnType<typeof vi.fn>;
  };
  let getInstitutionSettings: ReturnType<typeof vi.fn>;
  let updateInstitutionSettings: ReturnType<typeof vi.fn>;
  let show: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    authService = {
      user: { displayName: 'Admin', photoURL: null, email: 'admin@hospital.gob.ar' },
      accountProfile: { role: 'admin', status: 'approved' },
      isAdmin: () => authService.accountProfile?.role === 'admin',
      isApproved: () => authService.accountProfile?.status === 'approved',
      logout: vi.fn(),
    };
    getInstitutionSettings = vi.fn().mockReturnValue(of(initialSettings));
    updateInstitutionSettings = vi.fn().mockReturnValue(of(initialSettings));
    show = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authService },
        {
          provide: InstitutionSettingsService,
          useValue: { getInstitutionSettings, updateInstitutionSettings },
        },
        { provide: AppToastService, useValue: { show } },
        { provide: ConfirmDialogService, useValue: { confirmLogout: () => of(false) } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
  });

  it('no carga configuración institucional si el usuario no es admin', () => {
    authService.accountProfile = { role: 'user', status: 'approved' };
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();

    expect(component.canManageInstitution).toBe(false);
    expect(getInstitutionSettings).not.toHaveBeenCalled();
  });

  it('carga la configuración institucional para admin y guarda cambios válidos', () => {
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();

    expect(getInstitutionSettings).toHaveBeenCalledTimes(1);
    expect(component.institutionForm.controls.name.value).toBe('Hospital Central');
    expect(component.daySlots('monday').length).toBe(1);

    component.institutionForm.controls.name.setValue('  Hospital Municipal  ');
    component.saveInstitutionSettings();

    expect(updateInstitutionSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Hospital Municipal',
        email: 'contacto@hospital.gob.ar',
      }),
    );
    expect(show).toHaveBeenCalledWith('SETTINGS.INSTITUTION.SAVE_SUCCESS');
  });

  it('rechaza franjas con apertura >= cierre o solapadas', () => {
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();

    const mondaySlot = component.daySlots('monday').at(0);
    mondaySlot.setValue({ open: '16:00', close: '08:00' });
    expect(mondaySlot.hasError('invalidRange')).toBe(true);

    mondaySlot.setValue({ open: '08:00', close: '13:00' });
    component.addSlot('monday');
    component.daySlots('monday').at(1).setValue({ open: '12:00', close: '16:00' });
    expect(component.dayGroup('monday').hasError('overlappingSlots')).toBe(true);

    component.saveInstitutionSettings();
    expect(updateInstitutionSettings).not.toHaveBeenCalled();
  });

  it('informa el error si falla el guardado institucional', () => {
    updateInstitutionSettings.mockReturnValue(throwError(() => new Error('network')));
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();
    component.saveInstitutionSettings();

    expect(component.institutionSaveError).toBe('SETTINGS.INSTITUTION.SAVE_ERROR');
    expect(show).toHaveBeenCalledWith('SETTINGS.INSTITUTION.SAVE_ERROR', 'err');
  });
});

