import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { AccountStatus } from './account-status';

describe('AccountStatus', () => {
  let authService: {
    user: { displayName: string; email: string };
    accountProfile: {
      status: 'pending' | 'approved' | 'rejected' | 'disabled';
      role: 'admin' | 'administrative' | 'professional' | 'user';
    } | null;
    accountProfileError: unknown;
    refreshAccountProfile: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    authService = {
      user: { displayName: 'Profesional', email: 'professional@example.test' },
      accountProfile: { status: 'approved', role: 'professional' },
      accountProfileError: null,
      refreshAccountProfile: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      imports: [AccountStatus],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: AuthService, useValue: authService },
        { provide: ConfirmDialogService, useValue: { confirmLogout: () => of(true) } },
      ],
    });
  });

  it('renderiza el estado y el rol canónico', () => {
    const fixture = TestBed.createComponent(AccountStatus);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.status-badge')?.textContent).toContain('APPROVED');
    expect(element.querySelector('.role-badge')?.textContent).toContain(
      'ACCOUNT_STATUS.ROLE_PROFESSIONAL',
    );
  });

  it('sólo muestra pending cuando el backend devolvió explícitamente ese estado', () => {
    const fixture = TestBed.createComponent(AccountStatus);
    const component = fixture.componentInstance;

    authService.accountProfile = null;
    expect(component.status).toBe('unavailable');

    authService.accountProfile = { status: 'pending', role: 'user' };
    expect(component.status).toBe('pending');
  });

  it('cierra sesión y navega a login después de confirmar', async () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const component = TestBed.runInInjectionContext(() => new AccountStatus());

    component.logout();
    await Promise.resolve();
    await Promise.resolve();

    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
