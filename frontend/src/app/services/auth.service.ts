import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { User } from 'firebase/auth';

import { environment } from '../../environments/environment';
import { getFirebaseAuth } from '../firebase';
import { UserProfile, UserRole, UserStatus } from '../models/user';

export type UserAccountStatus = UserStatus;
export type { UserRole };
export type AccountProfile = UserProfile;

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  user: User | null = null;
  accountProfile: AccountProfile | null = null;

  private readonly http = inject(HttpClient);
  private authListenerStarted = false;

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

  async waitForAuthState(): Promise<void> {
    const auth = await getFirebaseAuth();
    await this.ensureAuthListener();
    await auth.authStateReady();
    this.user = auth.currentUser;

    if (this.user) {
      await this.refreshAccountProfile();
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
    this.user = credential.user;
    await this.refreshAccountProfile();
  }

  async loginWithEmail(email: string, password: string): Promise<void> {
    const auth = await getFirebaseAuth();
    const { signInWithEmailAndPassword } = await import('firebase/auth');

    const credential = await signInWithEmailAndPassword(auth, email, password);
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
    const { createUserWithEmailAndPassword, deleteUser, updateProfile } =
      await import('firebase/auth');
    const normalizedPhotoURL = photoURL?.trim();
    let createdUser: User | null = null;

    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      createdUser = credential.user;
      const profile: { displayName: string; photoURL?: string } = { displayName };
      if (normalizedPhotoURL) {
        profile.photoURL = normalizedPhotoURL;
      }

      await updateProfile(createdUser, profile);
      this.user = createdUser;
      await this.refreshAccountProfile();
    } catch (error) {
      try {
        if (createdUser) {
          await deleteUser(createdUser);
        }
      } finally {
        this.user = null;
        this.accountProfile = null;
      }
      throw error;
    }
  }

  async refreshAccountProfile(): Promise<AccountProfile | null> {
    if (!this.user) {
      this.accountProfile = null;
      return null;
    }

    try {
      const profile = await firstValueFrom(
        this.http.get<AccountProfile>(`${environment.backendApiUrl}/users/me`),
      );

      this.accountProfile = profile;
      return profile;
    } catch {
      this.accountProfile = null;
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

  getCurrentUser(): User | null {
    return this.user;
  }
}
