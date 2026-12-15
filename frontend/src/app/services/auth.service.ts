import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { Auth, User } from 'firebase/auth';

import { environment } from '../../environments/environment';
import { getFirebaseAuth } from '../firebase';
import { UserProfile, UserRole, UserStatus } from '../models/user';

export type UserAccountStatus = UserStatus;
export type { UserRole };
export type AccountProfile = UserProfile;

export interface AuthorizationRequestContext {
  readonly user: User;
  readonly profileGeneration: number;
}

export type AccountProfileErrorKind =
  'unauthenticated' | 'forbidden' | 'rate-limited' | 'server' | 'network' | 'unknown';

const TRANSIENT_PROFILE_ERROR_KINDS = new Set<AccountProfileErrorKind>([
  'rate-limited',
  'network',
  'server',
]);

export function isTransientAccountProfileError(kind: AccountProfileErrorKind | undefined): boolean {
  return kind !== undefined && TRANSIENT_PROFILE_ERROR_KINDS.has(kind);
}

const ACCOUNT_STATUS_FROM_ERROR_CODE: Record<string, UserStatus> = {
  ACCOUNT_PENDING: 'pending',
  ACCOUNT_REJECTED: 'rejected',
  ACCOUNT_DISABLED: 'disabled',
};

export class AccountProfileLoadError extends Error {
  constructor(
    readonly kind: AccountProfileErrorKind,
    readonly status: number,
    readonly retryAt: number | null,
    override readonly cause: unknown,
  ) {
    super('No se pudo verificar el perfil de la cuenta.');
    this.name = 'AccountProfileLoadError';
  }

  get retryAfterSeconds(): number | null {
    if (this.retryAt === null) return null;
    return Math.max(0, Math.ceil((this.retryAt - Date.now()) / 1000));
  }
}

export class RegistrationRecoveryError extends Error {
  constructor(
    readonly registrationError: unknown,
    readonly deletionError: unknown,
    readonly signOutError?: unknown,
  ) {
    super('No se pudo revertir de forma completa el registro fallido.');
    this.name = 'RegistrationRecoveryError';
  }
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private static readonly PROFILE_CACHE_MS = 5_000;

  user: User | null = null;
  accountProfile: AccountProfile | null = null;
  accountProfileError: AccountProfileLoadError | null = null;

  private readonly http = inject(HttpClient);
  private authListenerStarted = false;
  private authReadyPromise: Promise<void> | null = null;
  private registrationInProgress = false;
  private readonly suppressedAuthUserIds = new Set<string>();
  private profileRequest: Promise<AccountProfile> | null = null;
  private profileRequestUid: string | null = null;
  private profileUid: string | null = null;
  private profileLoadedAt = 0;
  private profileGeneration = 0;

  constructor(private router: Router) {
    void this.ensureAuthListener();
  }

  private async ensureAuthListener(): Promise<void> {
    if (this.authListenerStarted) {
      return;
    }
    this.authListenerStarted = true;

    const auth = await getFirebaseAuth();
    const { onAuthStateChanged } = await import('firebase/auth');

    onAuthStateChanged(auth, (user) => {
      if (this.registrationInProgress || this.isStaleAuthState(auth, user)) {
        return;
      }
      if (user && this.suppressedAuthUserIds.has(user.uid)) {
        return;
      }

      const userChanged = this.user?.uid !== user?.uid;
      this.user = user;

      if (user) {
        if (userChanged) this.invalidateAccountProfile();
        void this.getAccountProfile().catch(() => undefined);
      } else {
        this.invalidateAccountProfile();
        if (!this.router.url || !this.router.url.includes('/login')) {
          this.router.navigate(['/login']);
        }
      }
    });
  }

  private isStaleAuthState(auth: Auth, user: User | null): boolean {
    return (auth.currentUser?.uid ?? null) !== (user?.uid ?? null);
  }

  async waitForAuthState(): Promise<void> {
    if (!this.authReadyPromise) {
      this.authReadyPromise = this.initializeAuthState();
    }
    await this.authReadyPromise;
    if (this.user) {
      await this.getAccountProfile().catch(() => undefined);
    }
  }

  private async initializeAuthState(): Promise<void> {
    const auth = await getFirebaseAuth();
    await this.ensureAuthListener();
    await auth.authStateReady();
    const currentUser = auth.currentUser;
    const nextUser =
      currentUser && !this.suppressedAuthUserIds.has(currentUser.uid) ? currentUser : null;
    if (this.user?.uid !== nextUser?.uid) this.invalidateAccountProfile();
    this.user = nextUser;

    if (this.user) {
      await this.getAccountProfile().catch(() => undefined);
    } else {
      this.invalidateAccountProfile();
    }
  }

  async loginWithGoogle(): Promise<void> {
    const auth = await getFirebaseAuth();
    const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');

    const provider = new GoogleAuthProvider();

    provider.setCustomParameters({
      prompt: 'select_account',
    });

    const credential = await signInWithPopup(auth, provider);
    this.suppressedAuthUserIds.delete(credential.user.uid);
    this.user = credential.user;
    await this.refreshAccountProfile();
  }

  async loginWithEmail(email: string, password: string): Promise<void> {
    const auth = await getFirebaseAuth();
    const { signInWithEmailAndPassword } = await import('firebase/auth');

    const credential = await signInWithEmailAndPassword(auth, email, password);
    this.suppressedAuthUserIds.delete(credential.user.uid);
    this.user = credential.user;
    await this.refreshAccountProfile();
  }

  async registerWithEmail(
    email: string,
    password: string,
    displayName: string,
    photoURL?: string,
  ): Promise<void> {
    const auth = await getFirebaseAuth();
    const { createUserWithEmailAndPassword, deleteUser, signOut, updateProfile } =
      await import('firebase/auth');
    if (this.registrationInProgress) {
      throw new Error('Ya hay un registro en curso.');
    }
    this.registrationInProgress = true;

    const normalizedPhotoURL = photoURL?.trim();
    let createdUser: User | null = null;
    let completed = false;

    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      createdUser = credential.user;
      const profile: { displayName: string; photoURL?: string } = { displayName };
      if (normalizedPhotoURL) {
        profile.photoURL = normalizedPhotoURL;
      }

      await updateProfile(createdUser, profile);
      this.suppressedAuthUserIds.delete(createdUser.uid);
      this.user = createdUser;
      await this.refreshAccountProfile();
      completed = true;
    } catch (registrationError) {
      if (createdUser) {
        this.suppressedAuthUserIds.add(createdUser.uid);
        try {
          await deleteUser(createdUser);
        } catch (deletionError) {
          let signOutError: unknown;
          try {
            await signOut(auth);
          } catch (error) {
            signOutError = error;
          }
          throw new RegistrationRecoveryError(registrationError, deletionError, signOutError);
        }
      }
      throw registrationError;
    } finally {
      if (!completed) {
        this.user = null;
        this.invalidateAccountProfile();
      }
      this.registrationInProgress = false;
    }
  }

  async getAccountProfile(options: { force?: boolean } = {}): Promise<AccountProfile> {
    const requestedUser = this.user;
    if (!requestedUser) {
      this.invalidateAccountProfile();
      throw new AccountProfileLoadError('unauthenticated', 401, null, null);
    }

    const now = Date.now();
    if (
      !options.force &&
      (this.accountProfileError?.kind === 'unauthenticated' ||
        this.accountProfileError?.kind === 'forbidden')
    ) {
      throw this.accountProfileError;
    }
    if (
      this.accountProfileError?.kind === 'rate-limited' &&
      this.accountProfileError.retryAt !== null &&
      now < this.accountProfileError.retryAt
    ) {
      throw this.accountProfileError;
    }

    if (
      !options.force &&
      this.accountProfile &&
      this.profileUid === requestedUser.uid &&
      !this.accountProfileError &&
      now - this.profileLoadedAt < AuthService.PROFILE_CACHE_MS
    ) {
      return this.accountProfile;
    }

    if (this.profileRequest && this.profileRequestUid === requestedUser.uid) {
      return this.profileRequest;
    }

    const request = this.loadAccountProfile(requestedUser, this.profileGeneration);
    this.profileRequest = request;
    this.profileRequestUid = requestedUser.uid;

    try {
      return await request;
    } finally {
      if (this.profileRequest === request) {
        this.profileRequest = null;
        this.profileRequestUid = null;
      }
    }
  }

  async refreshAccountProfile(): Promise<AccountProfile | null> {
    return this.getAccountProfile({ force: true });
  }

  private async loadAccountProfile(
    requestedUser: User,
    requestedGeneration: number,
  ): Promise<AccountProfile> {
    try {
      const profile = await firstValueFrom(
        this.http.get<AccountProfile>(`${environment.backendApiUrl}/users/me`),
      );

      if (this.user?.uid !== requestedUser.uid || this.profileGeneration !== requestedGeneration) {
        throw new AccountProfileLoadError('unauthenticated', 401, null, null);
      }
      this.accountProfile = profile;
      this.accountProfileError = null;
      this.profileUid = requestedUser.uid;
      this.profileLoadedAt = Date.now();
      return profile;
    } catch (cause) {
      const error =
        cause instanceof AccountProfileLoadError ? cause : this.mapProfileLoadError(cause);
      if (this.user?.uid === requestedUser.uid && this.profileGeneration === requestedGeneration) {
        this.accountProfileError = error;
        if (error.kind === 'unauthenticated') {
          this.accountProfile = null;
          this.profileUid = null;
          this.profileLoadedAt = 0;
        }
      }
      throw error;
    }
  }

  private mapProfileLoadError(cause: unknown): AccountProfileLoadError {
    if (!(cause instanceof HttpErrorResponse)) {
      return new AccountProfileLoadError('unknown', 0, null, cause);
    }

    const kind: AccountProfileErrorKind =
      cause.status === 0
        ? 'network'
        : cause.status === 401
          ? 'unauthenticated'
          : cause.status === 403
            ? 'forbidden'
            : cause.status === 429
              ? 'rate-limited'
              : cause.status >= 500
                ? 'server'
                : 'unknown';
    const retryAt =
      cause.status === 429 ? this.parseRetryAfter(cause.headers.get('Retry-After')) : null;
    return new AccountProfileLoadError(kind, cause.status, retryAt, cause);
  }

  private parseRetryAfter(value: string | null): number {
    if (value) {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds >= 0) return Date.now() + seconds * 1_000;
      const date = Date.parse(value);
      if (Number.isFinite(date)) return Math.max(Date.now(), date);
    }
    return Date.now() + 1_000;
  }

  invalidateAccountProfile(): void {
    this.profileGeneration += 1;
    this.accountProfile = null;
    this.accountProfileError = null;
    this.profileUid = null;
    this.profileLoadedAt = 0;
    this.profileRequest = null;
    this.profileRequestUid = null;
  }

  updateCachedAccountProfile(
    profile: AccountProfile,
    context: AuthorizationRequestContext | null = this.getAuthorizationRequestContext(),
  ): void {
    if (
      !context ||
      this.user !== context.user ||
      this.profileGeneration !== context.profileGeneration
    ) {
      return;
    }
    if (profile.uid !== context.user.uid) return;

    // A successful mutation is newer than every profile GET started before it.
    // Invalidate their generation so a late response cannot overwrite this profile.
    this.invalidateAccountProfile();
    this.accountProfile = profile;
    this.accountProfileError = null;
    this.profileUid = context.user.uid;
    this.profileLoadedAt = Date.now();
  }

  getAuthorizationRequestContext(): AuthorizationRequestContext | null {
    return this.user ? { user: this.user, profileGeneration: this.profileGeneration } : null;
  }

  handleAuthorizationFailure(
    status: number,
    context: AuthorizationRequestContext | null,
    errorCode: string | null = null,
  ): void {
    if (status !== 401 && status !== 403) return;
    if (
      !context ||
      this.user !== context.user ||
      this.profileGeneration !== context.profileGeneration
    ) {
      return;
    }

    if (
      status === 403 &&
      errorCode &&
      ACCOUNT_STATUS_FROM_ERROR_CODE[errorCode] &&
      this.accountProfile
    ) {
      const nextStatus = ACCOUNT_STATUS_FROM_ERROR_CODE[errorCode];
      this.accountProfile = {
        ...this.accountProfile,
        status: nextStatus,
        active: nextStatus === 'approved' ? this.accountProfile.active : false,
      };
      this.accountProfileError = null;
      this.profileLoadedAt = 0;
      return;
    }

    this.invalidateAccountProfile();
    this.accountProfileError = new AccountProfileLoadError(
      status === 401 ? 'unauthenticated' : 'forbidden',
      status,
      null,
      null,
    );
  }

  async logout(): Promise<void> {
    const auth = await getFirebaseAuth();
    const { signOut } = await import('firebase/auth');

    await signOut(auth);
    this.user = null;
    this.invalidateAccountProfile();
  }

  isAuthenticated(): boolean {
    return this.user !== null;
  }

  isApproved(): boolean {
    if (this.accountProfile?.status !== 'approved') return false;
    if (!this.accountProfileError) return true;
    return isTransientAccountProfileError(this.accountProfileError.kind);
  }

  isAdmin(): boolean {
    return this.accountProfile?.role === 'admin';
  }

  canManagePatients(): boolean {
    return ['admin', 'administrative'].includes(this.accountProfile?.role ?? '');
  }

  canManageAppointments(): boolean {
    return ['admin', 'administrative'].includes(this.accountProfile?.role ?? '');
  }

  canAccessClinicalRecords(): boolean {
    return (
      this.accountProfile?.status === 'approved' &&
      this.accountProfile.active !== false &&
      this.accountProfile.role === 'professional' &&
      !!this.accountProfile.institutionId
    );
  }

  getCurrentUser(): User | null {
    return this.user;
  }
}
