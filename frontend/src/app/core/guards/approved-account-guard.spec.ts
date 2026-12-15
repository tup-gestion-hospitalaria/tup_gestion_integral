import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { approvedAccountGuard } from './approved-account-guard';

const route = {} as ActivatedRouteSnapshot;

describe('approvedAccountGuard', () => {
  let authService: {
    accountProfile: { status: string } | null;
    accountProfileError: { kind: string; retryAfterSeconds: number | null } | null;
    waitForAuthState: ReturnType<typeof vi.fn>;
    isAuthenticated: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(() => {
    authService = {
      accountProfile: { status: 'approved' },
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

  it('allows approved accounts', async () => {
    const state = { url: '/items' } as RouterStateSnapshot;
    const result = await TestBed.runInInjectionContext(() => approvedAccountGuard(route, state));
    expect(result).toBe(true);
  });

  it('redirects unauthenticated users to login with returnUrl', async () => {
    authService.isAuthenticated.mockReturnValue(false);
    const state = { url: '/items' } as RouterStateSnapshot;
    const result = await TestBed.runInInjectionContext(() => approvedAccountGuard(route, state));
    expect(result).toEqual(
      router.createUrlTree(['/login'], { queryParams: { returnUrl: '/items' } }),
    );
  });

  it.each(['pending', 'rejected', 'disabled'] as const)(
    'redirects %s accounts to cuenta-estado',
    async (status) => {
      authService.accountProfile = { status };
      const state = { url: '/items' } as RouterStateSnapshot;
      const result = await TestBed.runInInjectionContext(() => approvedAccountGuard(route, state));
      expect(result).toEqual(router.createUrlTree(['/cuenta-estado']));
    },
  );

  it('keeps an already approved session through a temporary profile error', async () => {
    authService.accountProfileError = { kind: 'rate-limited', retryAfterSeconds: 45 };
    const state = { url: '/items' } as RouterStateSnapshot;
    const result = await TestBed.runInInjectionContext(() => approvedAccountGuard(route, state));

    expect(result).toBe(true);
    expect(authService.accountProfile?.status).toBe('approved');
  });

  it('fails closed on a temporary profile error when the profile was never verified', async () => {
    authService.accountProfile = null;
    authService.accountProfileError = { kind: 'rate-limited', retryAfterSeconds: 45 };
    const state = { url: '/items' } as RouterStateSnapshot;
    const result = await TestBed.runInInjectionContext(() => approvedAccountGuard(route, state));

    expect(result).toEqual(
      router.createUrlTree(['/cuenta-estado'], {
        queryParams: {
          reason: 'profile-unavailable',
          error: 'rate-limited',
          retryAfter: 45,
        },
      }),
    );
  });
});
