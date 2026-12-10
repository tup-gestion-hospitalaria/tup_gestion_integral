import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { UpdateOwnProfile, UserProfile, UserRole, UserStatus } from '../models/user';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly usersUrl = `${environment.backendApiUrl}/users`;

  getMe(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.usersUrl}/me`);
  }

  updateMe(profile: UpdateOwnProfile): Observable<UserProfile> {
    return this.http.patch<UserProfile>(`${this.usersUrl}/me`, profile);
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
