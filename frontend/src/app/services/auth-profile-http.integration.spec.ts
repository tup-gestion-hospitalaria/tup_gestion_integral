import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import type { Auth, User } from 'firebase/auth';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import * as firebaseClient from '../firebase';
import { approvedAccountGuard } from '../core/guards/approved-account-guard';
import { authInterceptor } from '../core/interceptors/auth.interceptor';
import { AuthService } from './auth.service';
import { UserService } from './user.service';

const authHarness = vi.hoisted(() => {
  const harness: {
    currentUser: User | null;
    auth: { readonly currentUser: User | null; authStateReady: ReturnType<typeof vi.fn> };
  } = {
    currentUser: null,
    auth: {
      get currentUser() {
        return harness.currentUser;
      },
      authStateReady: vi.fn().mockResolvedValue(undefined),
    },
  };
  return harness;
});

vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => authHarness.auth),
  connectAuthEmulator: vi.fn(),
  onAuthStateChanged: vi.fn(() => vi.fn()),
  signOut: vi.fn().mockResolvedValue(undefined),
}));

describe('Auth profile HTTP integration', () => {
  let authService: AuthService;
  let userService: UserService;
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let previousAuthImpl: typeof firebaseClient.firebaseAuthLoader.getAuth;

  const createUser = (uid = 'integrated-user'): User =>
    ({ uid, getIdToken: vi.fn().mockResolvedValue(`token-${uid}`) }) as unknown as User;

  const waitForInterceptor = async (): Promise<void> => {
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  beforeEach(async () => {
    TestBed.resetTestingModule();
    authHarness.currentUser = null;
    authHarness.auth.authStateReady.mockClear();
    previousAuthImpl = firebaseClient.firebaseAuthLoader.getAuth;
    firebaseClient.firebaseAuthLoader.getAuth = vi
      .fn()
      .mockResolvedValue(authHarness.auth as unknown as Auth);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        AuthService,
        UserService,
      ],
    });

    authService = TestBed.inject(AuthService);
    userService = TestBed.inject(UserService);
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  afterEach(() => {
    httpTesting.verify();
    firebaseClient.firebaseAuthLoader.getAuth = previousAuthImpl;
    TestBed.resetTestingModule();
  });

  it.each([
    [401, 'unauthenticated'],
    [403, 'forbidden'],
  ] as const)(
    'preserves the HTTP %s classification from /users/me through the real interceptor',
    async (status, kind) => {
      const user = createUser(`current-${status}`);
      authHarness.currentUser = user;
      authService.user = user;
      authService.accountProfile = {
        uid: user.uid,
        status: 'approved',
        role: 'admin',
        active: true,
      } as never;

      const refresh = authService.refreshAccountProfile();
      await waitForInterceptor();
      const request = httpTesting.expectOne(`${environment.backendApiUrl}/users/me`);
      expect(request.request.headers.get('Authorization')).toBe(`Bearer token-${user.uid}`);
      request.flush({ message: 'Denied' }, { status, statusText: 'Denied' });

      await expect(refresh).rejects.toMatchObject({ status, kind });
      expect(authService.accountProfile).toBeNull();
      expect(authService.accountProfileError).toMatchObject({ status, kind });
    },
  );

  it.each([401, 403])(
    'ignores a late HTTP %s from an older session after the same UID logs in again',
    async (status) => {
      const oldUser = createUser('same-uid');
      authHarness.currentUser = oldUser;
      authService.user = oldUser;
      const oldRefresh = authService.refreshAccountProfile();
      await waitForInterceptor();
      const oldRequest = httpTesting.expectOne(`${environment.backendApiUrl}/users/me`);

      authService.invalidateAccountProfile();
      const newUser = createUser('same-uid');
      authHarness.currentUser = newUser;
      authService.user = newUser;
      const newRefresh = authService.refreshAccountProfile();
      await waitForInterceptor();
      const newRequest = httpTesting.expectOne(`${environment.backendApiUrl}/users/me`);
      newRequest.flush({
        uid: newUser.uid,
        status: 'approved',
        role: 'administrative',
        active: true,
      });
      await expect(newRefresh).resolves.toMatchObject({ role: 'administrative' });

      oldRequest.flush({ message: 'Old session denied' }, { status, statusText: 'Denied' });
      await expect(oldRefresh).rejects.toMatchObject({ status });
      expect(authService.accountProfile).toMatchObject({
        uid: newUser.uid,
        status: 'approved',
        role: 'administrative',
      });
      expect(authService.accountProfileError).toBeNull();
    },
  );

  it('does not let a pending GET overwrite a newer profile returned by PATCH', async () => {
    const user = createUser('profile-update-race');
    authHarness.currentUser = user;
    authService.user = user;

    const staleRefresh = authService.refreshAccountProfile();
    await waitForInterceptor();
    const staleRequest = httpTesting.expectOne(`${environment.backendApiUrl}/users/me`);

    const update = firstValueFrom(
      userService.updateMe({ displayName: 'Nombre actualizado', photoUrl: null }),
    );
    await waitForInterceptor();
    const patchRequest = httpTesting.expectOne(`${environment.backendApiUrl}/users/me`);
    expect(patchRequest.request.method).toBe('PATCH');
    patchRequest.flush({
      uid: user.uid,
      displayName: 'Nombre actualizado',
      status: 'approved',
      role: 'professional',
      active: true,
    });
    await update;

    staleRequest.flush({
      uid: user.uid,
      displayName: 'Anterior',
      status: 'pending',
      role: 'user',
      active: true,
    });
    await expect(staleRefresh).rejects.toMatchObject({ kind: 'unauthenticated' });
    expect(authService.accountProfile).toMatchObject({
      displayName: 'Nombre actualizado',
      status: 'approved',
      role: 'professional',
    });
    expect(authService.accountProfileError).toBeNull();
  });

  it('accepts pending only from a valid current backend response', async () => {
    const user = createUser('valid-pending');
    authHarness.currentUser = user;
    authService.user = user;

    const refresh = authService.refreshAccountProfile();
    await waitForInterceptor();
    httpTesting.expectOne(`${environment.backendApiUrl}/users/me`).flush({
      uid: user.uid,
      status: 'pending',
      role: 'user',
      active: true,
    });

    await expect(refresh).resolves.toMatchObject({ status: 'pending' });
    expect(authService.accountProfile?.status).toBe('pending');
    expect(authService.accountProfileError).toBeNull();
  });

  it('keeps the global profile and allowed navigation after a resource-specific 403', async () => {
    const user = createUser('clinical-resource-denial');
    authHarness.currentUser = user;
    authService.user = user;

    const profileRefresh = authService.refreshAccountProfile();
    await waitForInterceptor();
    httpTesting.expectOne(`${environment.backendApiUrl}/users/me`).flush({
      uid: user.uid,
      status: 'approved',
      role: 'professional',
      active: true,
      institutionId: 'institution-1',
    });
    await profileRefresh;

    const clinicalRequest = firstValueFrom(
      http.get(`${environment.backendApiUrl}/v1/patients/patient-1/clinical-records`),
    );
    await waitForInterceptor();
    httpTesting
      .expectOne(`${environment.backendApiUrl}/v1/patients/patient-1/clinical-records`)
      .flush(
        { code: 'CLINICAL_ACCESS_DENIED', message: 'Clinical access denied' },
        { status: 403, statusText: 'Forbidden' },
      );
    await expect(clinicalRequest).rejects.toMatchObject({ status: 403 });

    expect(authService.accountProfile).toMatchObject({
      uid: user.uid,
      status: 'approved',
      role: 'professional',
    });
    expect(authService.accountProfileError).toBeNull();

    const guardResult = await TestBed.runInInjectionContext(() =>
      approvedAccountGuard(
        {} as ActivatedRouteSnapshot,
        { url: '/appointments' } as RouterStateSnapshot,
      ),
    );
    expect(guardResult).toBe(true);
    httpTesting.expectNone(`${environment.backendApiUrl}/users/me`);
  });

  it('maps ACCOUNT_DISABLED from a protected resource without treating it as unavailable', async () => {
    const user = createUser('disabled-on-resource');
    authHarness.currentUser = user;
    authService.user = user;

    const profileRefresh = authService.refreshAccountProfile();
    await waitForInterceptor();
    httpTesting.expectOne(`${environment.backendApiUrl}/users/me`).flush({
      uid: user.uid,
      status: 'approved',
      role: 'admin',
      active: true,
    });
    await profileRefresh;

    const patientsRequest = firstValueFrom(http.get(`${environment.backendApiUrl}/patients`));
    await waitForInterceptor();
    httpTesting
      .expectOne(`${environment.backendApiUrl}/patients`)
      .flush(
        { code: 'ACCOUNT_DISABLED', message: 'Tu cuenta está deshabilitada.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await expect(patientsRequest).rejects.toMatchObject({ status: 403 });

    expect(authService.accountProfile).toMatchObject({
      uid: user.uid,
      status: 'disabled',
      active: false,
    });
    expect(authService.accountProfileError).toBeNull();

    const guardResult = TestBed.runInInjectionContext(() =>
      approvedAccountGuard({} as ActivatedRouteSnapshot, { url: '/items' } as RouterStateSnapshot),
    );
    await waitForInterceptor();
    httpTesting.expectOne(`${environment.backendApiUrl}/users/me`).flush({
      uid: user.uid,
      status: 'disabled',
      role: 'admin',
      active: false,
    });
    const result = await guardResult;
    expect(TestBed.inject(Router).serializeUrl(result as never)).toBe('/cuenta-estado');
    expect(authService.isApproved()).toBe(false);
    expect(authService.accountProfileError).toBeNull();
  });

  it('keeps the approved guard closed after a real interceptor-mediated revocation', async () => {
    const user = createUser('revoked-user');
    authHarness.currentUser = user;
    authService.user = user;

    const initialRefresh = authService.refreshAccountProfile();
    await waitForInterceptor();
    httpTesting
      .expectOne(`${environment.backendApiUrl}/users/me`)
      .flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await expect(initialRefresh).rejects.toMatchObject({ kind: 'forbidden' });

    const guardResult = TestBed.runInInjectionContext(() =>
      approvedAccountGuard(
        {} as ActivatedRouteSnapshot,
        { url: '/patients' } as RouterStateSnapshot,
      ),
    );
    await waitForInterceptor();
    httpTesting.expectNone(`${environment.backendApiUrl}/users/me`);

    const result = await guardResult;
    expect(TestBed.inject(Router).serializeUrl(result as never)).toContain(
      '/cuenta-estado?reason=profile-unavailable&error=forbidden',
    );
    expect(authService.isApproved()).toBe(false);
  });
});
