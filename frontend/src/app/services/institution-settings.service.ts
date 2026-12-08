import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  InstitutionSettings,
  InstitutionSettingsPayload,
} from '../models/institution-settings';

@Injectable({
  providedIn: 'root',
})
export class InstitutionSettingsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.backendApiUrl}/settings/institution`;

  getInstitutionSettings(): Observable<InstitutionSettings> {
    return this.http.get<InstitutionSettings>(this.endpoint);
  }

  updateInstitutionSettings(
    payload: InstitutionSettingsPayload,
  ): Observable<InstitutionSettings> {
    return this.http.put<InstitutionSettings>(this.endpoint, payload);
  }
}

