import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Institution,
  InstitutionCreatePayload,
  InstitutionPatchPayload,
} from '../models/institution';

@Injectable({
  providedIn: 'root',
})
export class InstitutionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.backendApiUrl}/institutions`;

  getMyInstitution(): Observable<Institution> {
    return this.http.get<Institution>(`${this.baseUrl}/me`);
  }

  createInstitution(payload: InstitutionCreatePayload): Observable<Institution> {
    return this.http.post<Institution>(this.baseUrl, payload);
  }

  patchMyInstitution(payload: InstitutionPatchPayload): Observable<Institution> {
    return this.http.patch<Institution>(`${this.baseUrl}/me`, payload);
  }
}
