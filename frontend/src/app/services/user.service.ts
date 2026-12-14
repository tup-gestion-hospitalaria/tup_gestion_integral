import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, from, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { UpdateOwnProfile, UserProfile, UserRole, UserStatus } from '../models/user';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly usersUrl = `${environment.backendApiUrl}/users`;

  getMe(): Observable<UserProfile> {
    return from(this.authService.getAccountProfile());
  }

  updateMe(profile: UpdateOwnProfile): Observable<UserProfile> {
    const authorizationContext = this.authService.getAuthorizationRequestContext();
    return this.http
      .patch<UserProfile>(`${this.usersUrl}/me`, profile)
      .pipe(
        tap((updated) =>
          this.authService.updateCachedAccountProfile(updated, authorizationContext),
        ),
      );
  }

  getUsers(): Observable<UserProfile[]> {
    return this.http.get<UserProfile[]>(this.usersUrl);
  }

  updateStatus(uid: string, status: UserStatus, role?: UserRole): Observable<UserProfile> {
    return this.http.patch<UserProfile>(`${this.usersUrl}/${encodeURIComponent(uid)}/status`, {
      status,
      ...(role ? { role } : {}),
    });
  }

  updateRole(uid: string, role: UserRole): Observable<UserProfile> {
    return this.http.patch<UserProfile>(`${this.usersUrl}/${encodeURIComponent(uid)}/role`, {
      role,
    });
  }

  listUsers(): Observable<UserProfile[]> {
    return this.http.get<UserProfile[]>(`${environment.backendApiUrl}/users`);
  }
}
