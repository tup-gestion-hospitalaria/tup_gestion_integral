import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { Patient } from '../../models/patient';
import { PatientService } from '../../services/patient.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { Items } from './items';

describe('Items', () => {
  const emptyPage = { items: [] as Patient[], page: 1, limit: 20, total: 0, totalPages: 0 };

  let getPatients: ReturnType<typeof vi.fn>;
  let getMe: ReturnType<typeof vi.fn>;
  let restorePatient: ReturnType<typeof vi.fn>;
  let confirmOpen: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    getPatients = vi.fn().mockReturnValue(of(emptyPage));
    getMe = vi.fn();
    restorePatient = vi.fn();
    confirmOpen = vi.fn().mockReturnValue(of(true));
    TestBed.configureTestingModule({
      imports: [Items],
      providers: [
        provideTranslateService(),
        {
          provide: PatientService,
          useValue: { getPatients, restorePatient },
        },
        { provide: UserService, useValue: { getMe } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ConfirmDialogService, useValue: { open: confirmOpen } },
        { provide: AppToastService, useValue: { show: vi.fn() } },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enables new patient action for admins', () => {
    getMe.mockReturnValue(
      of({
        uid: 'a-1',
        role: 'admin',
        status: 'approved',
        email: 'a@x.com',
        displayName: 'Admin',
        photoUrl: null,
        active: true,
      }),
    );

    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();

    expect(component.isAdmin).toBe(true);
  });

  it('does not grant admin UI for regular users', () => {
    getMe.mockReturnValue(
      of({
        uid: 'u-1',
        role: 'user',
        status: 'approved',
        email: 'u@x.com',
        displayName: 'User',
        photoUrl: null,
        active: true,
      }),
    );

    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();

    expect(component.isAdmin).toBe(false);
  });

  it.each(['admin', 'administrative'] as const)(
    'muestra en el DOM el alta de pacientes para %s',
    (role) => {
      getMe.mockReturnValue(
        of({
          uid: `${role}-1`,
          role,
          status: 'approved',
          email: `${role}@example.com`,
          displayName: role,
          photoUrl: null,
          active: true,
        }),
      );

      const fixture = TestBed.createComponent(Items);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.new-patient-btn')).not.toBeNull();
    },
  );

  it.each(['professional', 'user'] as const)(
    'oculta en el DOM el alta de pacientes para %s',
    (role) => {
      getMe.mockReturnValue(
        of({
          uid: `${role}-1`,
          role,
          status: 'approved',
          email: `${role}@example.com`,
          displayName: role,
          photoUrl: null,
          active: true,
        }),
      );

      const fixture = TestBed.createComponent(Items);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.new-patient-btn')).toBeNull();
    },
  );

  it('shows empty list when API returns no patients', () => {
    getMe.mockReturnValue(
      of({
        uid: 'u-1',
        role: 'user',
        status: 'approved',
        email: 'u@x.com',
        displayName: 'User',
        photoUrl: null,
        active: true,
      }),
    );

    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();

    expect(component.patients).toEqual([]);
    expect(component.total).toBe(0);
    expect(component.isLoading).toBe(false);
  });

  it('renderiza el estado vacío devuelto por la API', () => {
    getMe.mockReturnValue(
      of({
        uid: 'professional-1',
        role: 'professional',
        status: 'approved',
        email: 'professional@example.com',
        displayName: 'Profesional',
        photoUrl: null,
        active: true,
      }),
    );

    const fixture = TestBed.createComponent(Items);
    fixture.detectChanges();

    const emptyState = fixture.nativeElement.querySelector('.ui-state-empty') as HTMLElement;
    expect(emptyState).not.toBeNull();
    expect(emptyState.textContent).toContain('ITEMS.NO_RESULTS');
  });

  it('surfaces load error key when patient list fails', () => {
    getMe.mockReturnValue(
      of({
        uid: 'u-1',
        role: 'user',
        status: 'approved',
        email: 'u@x.com',
        displayName: 'User',
        photoUrl: null,
        active: true,
      }),
    );
    getPatients.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 503, statusText: 'Unavailable' })),
    );

    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();

    expect(component.errorMessage).toBe('ITEMS.LOAD_ERROR');
    expect(component.isLoading).toBe(false);
  });

  it('distinguishes empty catalog from search with no matches', () => {
    getMe.mockReturnValue(
      of({
        uid: 'u-1',
        role: 'user',
        status: 'approved',
        email: 'u@x.com',
        displayName: 'User',
        photoUrl: null,
        active: true,
      }),
    );
    const seeded: Patient = {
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
    };
    getPatients
      .mockReturnValueOnce(of({ items: [seeded], page: 1, limit: 20, total: 1, totalPages: 1 }))
      .mockReturnValueOnce(of(emptyPage));

    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();
    expect(component.total).toBe(1);

    component.filterText = 'zzz-nomatch';
    component.onSearchInput();
    vi.advanceTimersByTime(300);

    expect(getPatients).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'zzz-nomatch', page: 1 }),
    );
    expect(component.total).toBe(0);
  });

  it('requests deleted patients when the inactive filter is selected', () => {
    getMe.mockReturnValue(of({ role: 'admin', status: 'approved' }));
    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();
    component.activeFilter = 'inactive';
    component.onActiveFilterChange();

    expect(getPatients).toHaveBeenLastCalledWith(
      expect.objectContaining({ active: false, includeDeleted: true }),
    );
  });

  it('restores an inactive patient with its version', () => {
    getMe.mockReturnValue(of({ role: 'admin', status: 'approved' }));
    restorePatient.mockReturnValue(of({ id: 'p-1', active: true, version: 4 }));
    const inactive = {
      id: 'p-1',
      active: false,
      version: 3,
      fullName: 'Ana',
      lastName: 'Pérez',
    } as Patient;
    const component = TestBed.runInInjectionContext(() => new Items());
    component.ngOnInit();
    component.patients = [inactive];

    component.restorePatient(inactive);

    expect(confirmOpen).toHaveBeenCalled();
    expect(restorePatient).toHaveBeenCalledWith('p-1', 3);
    expect(component.patients[0].active).toBe(true);
  });
});
