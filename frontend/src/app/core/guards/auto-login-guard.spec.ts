import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { autoLoginGuard } from './auto-login-guard';

const route = {} as ActivatedRouteSnapshot;
const state = {} as RouterStateSnapshot;

describe('autoLoginGuard', () => {
  let authService: {
    accountProfile: { status: string } | null;
    accountProfileError: null;
    waitForAuthState: ReturnType<typeof vi.fn>;
    isAuthenticated: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(() => {
    TestBed.resetTestingModule();
    authService = {
      accountProfile: { status: 'approved' },
      accountProfileError: null,
      waitForAuthState: vi.fn().mockResolvedValue(undefined),
      isAuthenticated: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    });

    router = TestBed.inject(Router);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('waits for auth state and redirects to items when authenticated', async () => {
    authService.isAuthenticated.mockReturnValue(true);

    const result = await TestBed.runInInjectionContext(() => autoLoginGuard(route, state));

    expect(authService.waitForAuthState).toHaveBeenCalled();
    expect(result).toEqual(router.createUrlTree(['/items']));
  });

  it('allows access to login when not authenticated', async () => {
    authService.isAuthenticated.mockReturnValue(false);

    const result = await TestBed.runInInjectionContext(() => autoLoginGuard(route, state));

    expect(authService.waitForAuthState).toHaveBeenCalled();
    expect(result).toBe(true);
  });

  it.each(['pending', 'rejected'] as const)(
    'redirects %s authenticated users to cuenta-estado',
    async (status) => {
      authService.isAuthenticated.mockReturnValue(true);
      authService.accountProfile = { status };

      const result = await TestBed.runInInjectionContext(() => autoLoginGuard(route, state));

      expect(result).toEqual(router.createUrlTree(['/cuenta-estado']));
    },
  );
});
