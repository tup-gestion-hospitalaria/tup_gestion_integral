import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { Auth, User } from 'firebase/auth';

import * as firebaseClient from '../firebase';
import { AccountProfileLoadError, AuthService, RegistrationRecoveryError } from './auth.service';

interface AuthHarness {
  currentUser: User | null;
  authStateCallback: ((user: User | null) => void) | undefined;
  authStateReady: ReturnType<typeof vi.fn>;
  auth: {
    readonly currentUser: User | null;
    authStateReady: ReturnType<typeof vi.fn>;
    emulatorConfig: Record<string, unknown>;
  };
}

const authHarness = vi.hoisted((): AuthHarness => {
  const harness: AuthHarness = {
    currentUser: null,
    authStateCallback: undefined,
    authStateReady: vi.fn().mockResolvedValue(undefined),
    auth: {
      get currentUser() {
        return harness.currentUser;
      },
      authStateReady: vi.fn().mockResolvedValue(undefined),
      emulatorConfig: {},
    },
  };
  harness.auth.authStateReady = harness.authStateReady;
  return harness;
});

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({})),
}));

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => authHarness.auth),
  connectAuthEmulator: vi.fn(),
  onAuthStateChanged: vi.fn((_auth: unknown, callback: (user: User | null) => void) => {
    authHarness.authStateCallback = callback;
    return vi.fn();
  }),
  signOut: vi.fn().mockResolvedValue(undefined),
  GoogleAuthProvider: vi.fn().mockImplementation(() => ({
    setCustomParameters: vi.fn(),
  })),
  signInWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: vi.fn(),
  updateProfile: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let router: { navigate: ReturnType<typeof vi.fn>; url: string };
  let httpTesting: HttpTestingController;
  let previousAuthImpl: typeof firebaseClient.firebaseAuthLoader.getAuth;

  beforeEach(async () => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
    authHarness.currentUser = null;
    authHarness.authStateCallback = undefined;
    authHarness.authStateReady.mockClear();
    previousAuthImpl = firebaseClient.firebaseAuthLoader.getAuth;
    firebaseClient.firebaseAuthLoader.getAuth = vi
      .fn()
      .mockResolvedValue(authHarness.auth as unknown as Auth);
    router = { navigate: vi.fn(), url: '/' };

    TestBed.configureTestingModule({
      providers: [AuthService, { provide: Router, useValue: router }, provideHttpClientTesting()],
    });

    service = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  afterEach(() => {
    httpTesting.verify();
    firebaseClient.firebaseAuthLoader.getAuth = previousAuthImpl;
    TestBed.resetTestingModule();
  });

  it('waitForAuthState waits for Firebase and syncs user', async () => {
    const user = { uid: '1' } as User;
    authHarness.currentUser = user;
    vi.spyOn(service, 'getAccountProfile').mockResolvedValue({ uid: '1' } as never);

    await service.waitForAuthState();

    expect(authHarness.authStateReady).toHaveBeenCalled();
    expect(service.user).toBe(user);
  });

  it('isAuthenticated reflects current user', async () => {
    const user = { uid: '1' } as User;
    authHarness.currentUser = user;
    vi.spyOn(service, 'getAccountProfile').mockResolvedValue({ uid: '1' } as never);
    await service.waitForAuthState();
    expect(service.isAuthenticated()).toBe(true);

    authHarness.currentUser = null;
    service.user = null;
    expect(service.isAuthenticated()).toBe(false);
  });

  it('getCurrentUser returns synced user', async () => {
    const user = { uid: '1' } as User;
    authHarness.currentUser = user;
    vi.spyOn(service, 'getAccountProfile').mockResolvedValue({ uid: '1' } as never);
    await service.waitForAuthState();

    expect(service.getCurrentUser()).toBe(user);
  });

  it('logout signs out and clears user', async () => {
    const { signOut } = await import('firebase/auth');
    service.user = { uid: '1' } as User;

    await service.logout();

    expect(signOut).toHaveBeenCalledWith(authHarness.auth);
    expect(service.user).toBeNull();
  });

  it('registers without sending an empty photoURL', async () => {
    const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
    const user = { uid: 'new-user' } as User;
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user } as never);
    vi.mocked(updateProfile).mockResolvedValue(undefined);
    vi.spyOn(service, 'refreshAccountProfile').mockResolvedValue(null);

    await service.registerWithEmail('new@example.test', 'Password123!', 'Nuevo', '   ');

    expect(updateProfile).toHaveBeenCalledWith(user, { displayName: 'Nuevo' });
    expect(service.user).toBe(user);
  });

  it('registers with a valid normalized photoURL', async () => {
    const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
    const user = { uid: 'new-user-with-photo' } as User;
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user } as never);
    vi.mocked(updateProfile).mockResolvedValue(undefined);
    vi.spyOn(service, 'refreshAccountProfile').mockResolvedValue(null);

    await service.registerWithEmail(
      'photo@example.test',
      'Password123!',
      'Con foto',
      '  https://example.test/avatar.png  ',
    );

    expect(updateProfile).toHaveBeenCalledWith(user, {
      displayName: 'Con foto',
      photoURL: 'https://example.test/avatar.png',
    });
  });

  it('removes an incomplete account and allows registration to be retried', async () => {
    const { createUserWithEmailAndPassword, deleteUser, updateProfile } =
      await import('firebase/auth');
    const incompleteUser = { uid: 'incomplete-user' } as User;
    const retriedUser = { uid: 'retried-user' } as User;
    vi.mocked(createUserWithEmailAndPassword)
      .mockResolvedValueOnce({ user: incompleteUser } as never)
      .mockResolvedValueOnce({ user: retriedUser } as never);
    vi.mocked(updateProfile)
      .mockRejectedValueOnce(new Error('profile update failed'))
      .mockResolvedValueOnce(undefined);
    vi.mocked(deleteUser).mockResolvedValue(undefined);
    vi.spyOn(service, 'refreshAccountProfile').mockResolvedValue(null);

    await expect(
      service.registerWithEmail('retry@example.test', 'Password123!', 'Reintento'),
    ).rejects.toThrow('profile update failed');
    expect(deleteUser).toHaveBeenCalledWith(incompleteUser);
    expect(service.user).toBeNull();
    expect(service.accountProfile).toBeNull();

    await service.registerWithEmail('retry@example.test', 'Password123!', 'Reintento');

    expect(createUserWithEmailAndPassword).toHaveBeenCalledTimes(2);
    expect(updateProfile).toHaveBeenCalledTimes(2);
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(service.user).toBe(retriedUser);
  });

  it('signs out and preserves recovery errors when deleting an incomplete account fails', async () => {
    const { createUserWithEmailAndPassword, deleteUser, signOut, updateProfile } =
      await import('firebase/auth');
    const incompleteUser = { uid: 'undeletable-user' } as User;
    const registrationError = new Error('profile update failed');
    const deletionError = new Error('delete failed');
    let rejectProfileUpdate!: (reason: Error) => void;
    const profileUpdate = new Promise<void>((_resolve, reject) => {
      rejectProfileUpdate = reject;
    });
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: incompleteUser } as never);
    vi.mocked(updateProfile).mockReturnValue(profileUpdate);
    vi.mocked(deleteUser).mockRejectedValue(deletionError);
    vi.mocked(signOut).mockResolvedValue(undefined);

    const registration = service.registerWithEmail(
      'undeletable@example.test',
      'Password123!',
      'Incompleto',
    );
    await vi.waitFor(() => expect(updateProfile).toHaveBeenCalled());
    authHarness.currentUser = incompleteUser;
    authHarness.authStateCallback?.(incompleteUser);
    expect(service.user).toBeNull();
    rejectProfileUpdate(registrationError);

    const recoveryError = await registration.catch((error: unknown) => error);
    expect(recoveryError).toBeInstanceOf(RegistrationRecoveryError);
    expect(recoveryError).toMatchObject({
      name: 'RegistrationRecoveryError',
      registrationError,
      deletionError,
      signOutError: undefined,
    });
    expect(signOut).toHaveBeenCalledWith(authHarness.auth);
    expect(service.user).toBeNull();
    expect(service.accountProfile).toBeNull();

    authHarness.authStateCallback?.(incompleteUser);
    expect(service.user).toBeNull();
  });

  it('ignores a profile response completed after the auth user changed', async () => {
    const authenticatedUser = { uid: 'profile-race-user' } as User;
    authHarness.currentUser = authenticatedUser;
    service.user = authenticatedUser;

    const refresh = service.refreshAccountProfile();
    const request = httpTesting.expectOne((candidate) => candidate.url.endsWith('/users/me'));
    authHarness.currentUser = null;
    authHarness.authStateCallback?.(null);
    request.flush({ uid: authenticatedUser.uid, status: 'approved' });

    await expect(refresh).rejects.toMatchObject({ kind: 'unauthenticated', status: 401 });
    expect(service.user).toBeNull();
    expect(service.accountProfile).toBeNull();
  });

  it('ignores an old response after the same UID starts a new session generation', async () => {
    const authenticatedUser = { uid: 'same-user-new-session' } as User;
    service.user = authenticatedUser;
    const refresh = service.refreshAccountProfile();
    const request = httpTesting.expectOne((candidate) => candidate.url.endsWith('/users/me'));

    service.invalidateAccountProfile();
    service.user = authenticatedUser;
    request.flush({ uid: authenticatedUser.uid, status: 'approved' });

    await expect(refresh).rejects.toMatchObject({ kind: 'unauthenticated', status: 401 });
    expect(service.accountProfile).toBeNull();
  });

  it('deduplicates concurrent profile requests and reuses the short-lived result', async () => {
    const authenticatedUser = { uid: 'concurrent-user' } as User;
    service.user = authenticatedUser;

    const first = service.getAccountProfile();
    const second = service.getAccountProfile();
    const request = httpTesting.expectOne((candidate) => candidate.url.endsWith('/users/me'));
    request.flush({
      uid: authenticatedUser.uid,
      status: 'approved',
      role: 'admin',
      active: true,
    });

    const [firstProfile, secondProfile] = await Promise.all([first, second]);
    expect(firstProfile).toBe(secondProfile);
    await expect(service.getAccountProfile()).resolves.toBe(firstProfile);
    httpTesting.expectNone((candidate) => candidate.url.endsWith('/users/me'));
  });

  it('keeps a verified profile but fails closed and respects Retry-After after a 429', async () => {
    const authenticatedUser = { uid: 'rate-limited-user' } as User;
    service.user = authenticatedUser;

    const initial = service.getAccountProfile();
    httpTesting
      .expectOne((candidate) => candidate.url.endsWith('/users/me'))
      .flush({
        uid: authenticatedUser.uid,
        status: 'approved',
        role: 'admin',
        active: true,
      });
    await initial;

    const refresh = service.refreshAccountProfile();
    httpTesting
      .expectOne((candidate) => candidate.url.endsWith('/users/me'))
      .flush(
        { message: 'Too many requests' },
        { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '60' } },
      );

    await expect(refresh).rejects.toMatchObject({ kind: 'rate-limited', status: 429 });
    expect(service.accountProfile?.uid).toBe(authenticatedUser.uid);
    expect(service.accountProfileError?.retryAfterSeconds).toBeGreaterThan(0);
    await expect(service.getAccountProfile()).rejects.toBe(service.accountProfileError);
    httpTesting.expectNone((candidate) => candidate.url.endsWith('/users/me'));
  });

  it.each([
    [403, 'forbidden'],
    [500, 'server'],
  ] as const)(
    'classifies HTTP %s without converting it to an account status',
    async (status, kind) => {
      const authenticatedUser = { uid: `error-${status}` } as User;
      service.user = authenticatedUser;
      const refresh = service.refreshAccountProfile();
      httpTesting
        .expectOne((candidate) => candidate.url.endsWith('/users/me'))
        .flush({ message: 'temporary failure' }, { status, statusText: 'Failure' });

      await expect(refresh).rejects.toMatchObject({ kind, status });
      expect(service.accountProfile).toBeNull();
      expect(service.accountProfileError?.kind).toBe(kind);
    },
  );

  it('classifies network errors independently from account state', async () => {
    const authenticatedUser = { uid: 'network-error' } as User;
    service.user = authenticatedUser;
    const refresh = service.refreshAccountProfile();
    httpTesting
      .expectOne((candidate) => candidate.url.endsWith('/users/me'))
      .error(new ProgressEvent('network error'));

    await expect(refresh).rejects.toMatchObject({ kind: 'network', status: 0 });
    expect(service.accountProfileError?.kind).toBe('network');
  });

  it('maps ACCOUNT_DISABLED from a protected resource into the cached profile status', () => {
    const authenticatedUser = { uid: 'disabled-mid-session' } as User;
    service.user = authenticatedUser;
    service.accountProfile = {
      uid: authenticatedUser.uid,
      status: 'approved',
      active: true,
    } as never;

    const context = service.getAuthorizationRequestContext();
    service.handleAuthorizationFailure(403, context, 'ACCOUNT_DISABLED');

    expect(service.accountProfile).toMatchObject({
      uid: authenticatedUser.uid,
      status: 'disabled',
      active: false,
    });
    expect(service.accountProfileError).toBeNull();
    expect(service.isApproved()).toBe(false);
  });

  it('stays approved through a transient profile error after the session was verified', () => {
    service.accountProfile = { uid: '1', status: 'approved', active: true } as never;
    service.accountProfileError = new AccountProfileLoadError(
      'rate-limited',
      429,
      Date.now() + 60_000,
      null,
    );

    expect(service.isApproved()).toBe(true);
  });

  it('parses Retry-After as an HTTP date', async () => {
    const authenticatedUser = { uid: 'retry-after-date' } as User;
    service.user = authenticatedUser;
    service.accountProfile = {
      uid: authenticatedUser.uid,
      status: 'approved',
      active: true,
    } as never;
    const retryAfterDate = new Date(Date.now() + 120_000).toUTCString();

    const refresh = service.refreshAccountProfile();
    httpTesting
      .expectOne((candidate) => candidate.url.endsWith('/users/me'))
      .flush(
        { message: 'Too many requests' },
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: { 'Retry-After': retryAfterDate },
        },
      );

    await expect(refresh).rejects.toMatchObject({ kind: 'rate-limited', status: 429 });
    expect(service.accountProfileError?.retryAfterSeconds).toBeGreaterThan(60);
  });

  it('clears the cached profile when the backend returns 401', async () => {
    const authenticatedUser = { uid: 'expired-session' } as User;
    service.user = authenticatedUser;
    service.accountProfile = { uid: authenticatedUser.uid, status: 'approved' } as never;

    const refresh = service.refreshAccountProfile();
    httpTesting
      .expectOne((candidate) => candidate.url.endsWith('/users/me'))
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    await expect(refresh).rejects.toMatchObject({ kind: 'unauthenticated', status: 401 });
    expect(service.accountProfile).toBeNull();
  });

  it('syncs user and triggers profile refresh without breaking deep links on auth state change', () => {
    router.navigate.mockClear();
    const refreshSpy = vi
      .spyOn(service, 'getAccountProfile')
      .mockResolvedValue({ uid: '1' } as never);
    const user = { uid: '1' } as User;
    authHarness.currentUser = user;
    authHarness.authStateCallback?.(user);

    expect(service.user).toEqual({ uid: '1' });
    expect(refreshSpy).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('navigates to login when auth state has no user', () => {
    router.navigate.mockClear();
    authHarness.currentUser = null;
    authHarness.authStateCallback?.(null);

    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });
});
