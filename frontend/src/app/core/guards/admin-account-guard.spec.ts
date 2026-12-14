import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { adminAccountGuard } from './admin-account-guard';

const route = {} as ActivatedRouteSnapshot;
const state = { url: '/items/nuevo' } as RouterStateSnapshot;

describe('adminAccountGuard', () => {
  let authService: {
    accountProfile: { status: string; role: string };
    accountProfileError: null;
    waitForAuthState: ReturnType<typeof vi.fn>;
    isAuthenticated: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(() => {
    authService = {
      accountProfile: { status: 'approved', role: 'admin' },
      accountProfileError: null,
      waitForAuthState: vi.fn().mockResolvedValue(undefined),
      isAuthenticated: vi.fn().mockReturnValue(true),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('permite administradores aprobados', async () => {
    const result = await TestBed.runInInjectionContext(() => adminAccountGuard(route, state));
    expect(result).toBe(true);
  });

  it.each(['administrative', 'professional', 'user'])(
    'redirige el rol no administrador %s al listado',
    async (role) => {
      authService.accountProfile.role = role;
      const result = await TestBed.runInInjectionContext(() => adminAccountGuard(route, state));
      expect(result).toEqual(router.createUrlTree(['/items']));
    },
  );

  it('redirige sin sesión a login con returnUrl', async () => {
    authService.isAuthenticated.mockReturnValue(false);
    const result = await TestBed.runInInjectionContext(() => adminAccountGuard(route, state));
    expect(result).toEqual(
      router.createUrlTree(['/login'], { queryParams: { returnUrl: '/items/nuevo' } }),
    );
  });

  it.each(['pending', 'rejected', 'disabled'])(
    'redirige cuentas %s a cuenta-estado',
    async (status) => {
      authService.accountProfile = { status, role: 'admin' };
      const result = await TestBed.runInInjectionContext(() => adminAccountGuard(route, state));
      expect(result).toEqual(router.createUrlTree(['/cuenta-estado']));
    },
  );
});
