import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { Layout } from './layout';

describe('Layout', () => {
  it('confirma logout, limpia la sesión y navega a login', async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const navigate = vi.fn().mockResolvedValue(true);
    const router = { events: new Subject(), navigate, url: '/items' };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: BreakpointObserver,
          useValue: { observe: () => of({ matches: false, breakpoints: {} }) },
        },
        { provide: Router, useValue: router },
        {
          provide: AuthService,
          useValue: { logout, isApproved: () => true, isAdmin: () => false },
        },
        { provide: ConfirmDialogService, useValue: { confirmLogout: () => of(true) } },
      ],
    });

    const component = TestBed.runInInjectionContext(
      () => new Layout(TestBed.inject(BreakpointObserver)),
    );
    component.logout();
    await Promise.resolve();
    await Promise.resolve();

    expect(logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
