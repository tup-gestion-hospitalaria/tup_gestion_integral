import { HttpClient } from '@angular/common/http';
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
  user: User | null = null;
  accountProfile: AccountProfile | null = null;

  private readonly http = inject(HttpClient);
  private authListenerStarted = false;
  private registrationInProgress = false;
  private readonly suppressedAuthUserIds = new Set<string>();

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

      this.user = user;

      if (user) {
        void this.refreshAccountProfile();
      } else {
        this.accountProfile = null;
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
    const auth = await getFirebaseAuth();
    await this.ensureAuthListener();
    await auth.authStateReady();
    const currentUser = auth.currentUser;
    this.user =
      currentUser && !this.suppressedAuthUserIds.has(currentUser.uid) ? currentUser : null;

    if (this.user) {
      await this.refreshAccountProfile();
    } else {
      this.accountProfile = null;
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
        this.accountProfile = null;
      }
      this.registrationInProgress = false;
    }
  }

  async refreshAccountProfile(): Promise<AccountProfile | null> {
    const requestedUser = this.user;
    if (!requestedUser) {
      this.accountProfile = null;
      return null;
    }

    try {
      const profile = await firstValueFrom(
        this.http.get<AccountProfile>(`${environment.backendApiUrl}/users/me`),
      );

      if (this.user?.uid !== requestedUser.uid) {
        return null;
      }
      this.accountProfile = profile;
      return profile;
    } catch {
      if (this.user?.uid === requestedUser.uid) {
        this.accountProfile = null;
      }
      return null;
    }
  }

  async logout(): Promise<void> {
    const auth = await getFirebaseAuth();
    const { signOut } = await import('firebase/auth');

    await signOut(auth);
    this.user = null;
    this.accountProfile = null;
  }

  isAuthenticated(): boolean {
    return this.user !== null;
  }

  isApproved(): boolean {
    return this.accountProfile?.status === 'approved';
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
