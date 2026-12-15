import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { UserProfile } from '../../models/user';
import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { Settings } from './settings';

describe('Settings', () => {
  const profile: UserProfile = {
    uid: 'user-1',
    email: 'ana@example.com',
    displayName: 'Ana',
    photoUrl: null,
    role: 'user',
    status: 'approved',
    active: true,
  };

  let authService: {
    user: object;
    accountProfile: UserProfile | null;
    logout: ReturnType<typeof vi.fn>;
  };
  let updateMe: ReturnType<typeof vi.fn>;
  let show: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    authService = {
      user: { displayName: 'Ana Firebase', photoURL: null, email: profile.email },
      accountProfile: profile,
      logout: vi.fn(),
    };
    updateMe = vi.fn();
    show = vi.fn();
    TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        provideTranslateService(),
        { provide: AuthService, useValue: authService },
        { provide: UserService, useValue: { updateMe } },
        { provide: AppToastService, useValue: { show } },
        { provide: ConfirmDialogService, useValue: { confirmLogout: () => of(false) } },
      ],
    });
  });

  it('renderiza estado y rol de la cuenta', () => {
    const fixture = TestBed.createComponent(Settings);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.status-badge')?.textContent).toContain(
      'SETTINGS.STATUS_APPROVED',
    );
    expect(element.querySelector('.account-summary strong')?.textContent).toContain(
      'SETTINGS.ROLE_USER',
    );
  });

  it('no llama al backend con un perfil inválido', () => {
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();
    component.profileForm.patchValue({ displayName: ' ', photoUrl: 'ftp://invalid.test' });

    component.saveProfile();

    expect(component.profileForm.invalid).toBe(true);
    expect(component.profileForm.controls.displayName.touched).toBe(true);
    expect(updateMe).not.toHaveBeenCalled();
  });

  it('carga y guarda el perfil normalizado', () => {
    const updated = { ...profile, displayName: 'Ana Pérez', photoUrl: 'https://img.test/ana.jpg' };
    updateMe.mockReturnValue(of(updated));
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();

    expect(component.profileForm.controls.displayName.value).toBe('Ana');
    component.profileForm.setValue({
      displayName: '  Ana Pérez  ',
      photoUrl: ' https://img.test/ana.jpg ',
    });
    component.saveProfile();

    expect(updateMe).toHaveBeenCalledWith({
      displayName: 'Ana Pérez',
      photoUrl: 'https://img.test/ana.jpg',
    });
    expect(component.profileForm.getRawValue()).toEqual({
      displayName: updated.displayName,
      photoUrl: updated.photoUrl,
    });
    expect(authService.accountProfile).toBe(profile);
    expect(show).toHaveBeenCalledWith('SETTINGS.PROFILE_SAVE_SUCCESS');
  });

  it('informa el error y conserva el formulario cuando falla el guardado', () => {
    updateMe.mockReturnValue(throwError(() => new Error('network')));
    const component = TestBed.runInInjectionContext(() => new Settings());
    component.ngOnInit();
    component.saveProfile();

    expect(component.saveError).toBe('SETTINGS.PROFILE_SAVE_ERROR');
    expect(component.profileForm.controls.displayName.value).toBe('Ana');
  });
});
