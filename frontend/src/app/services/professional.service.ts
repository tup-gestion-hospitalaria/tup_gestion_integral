import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Professional,
  ProfessionalAvailabilityPayload,
  ProfessionalIdentityCheckResult,
  ProfessionalListParams,
  ProfessionalPage,
  ProfessionalWritePayload,
} from '../models/professional';

@Injectable({
  providedIn: 'root',
})
export class ProfessionalService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.backendApiUrl}/professionals`;

  getProfessionals(params: ProfessionalListParams = {}): Observable<ProfessionalPage> {
    let httpParams = new HttpParams();

    if (params.page !== undefined) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.limit !== undefined) {
      httpParams = httpParams.set('limit', String(params.limit));
    }
    if (params.q) {
      httpParams = httpParams.set('q', params.q);
    }
    if (params.specialtyId) {
      httpParams = httpParams.set('specialtyId', params.specialtyId);
    }
    if (params.active !== undefined) {
      httpParams = httpParams.set('active', String(params.active));
    }
    if (params.sort) {
      httpParams = httpParams.set('sort', params.sort);
    }
    if (params.order) {
      httpParams = httpParams.set('order', params.order);
    }

    return this.http.get<ProfessionalPage>(this.baseUrl, { params: httpParams });
  }

  getProfessional(id: string): Observable<Professional> {
    return this.http.get<Professional>(`${this.baseUrl}/${id}`);
  }

  createProfessional(payload: ProfessionalWritePayload): Observable<Professional> {
    return this.http.post<Professional>(this.baseUrl, payload);
  }

  updateProfessional(
    id: string,
    payload: Partial<ProfessionalWritePayload>,
  ): Observable<Professional> {
    return this.http.patch<Professional>(`${this.baseUrl}/${id}`, payload);
  }

  replaceProfessional(id: string, payload: ProfessionalWritePayload): Observable<Professional> {
    return this.http.put<Professional>(`${this.baseUrl}/${id}`, payload);
  }

  deactivateProfessional(id: string): Observable<Professional> {
    return this.http.delete<Professional>(`${this.baseUrl}/${id}`);
  }

  setAvailability(id: string, payload: ProfessionalAvailabilityPayload): Observable<Professional> {
    return this.http.put<Professional>(`${this.baseUrl}/${id}/availability`, payload);
  }

  checkIdentity(params: {
    documentType?: string;
    documentNumber?: string;
    cuil?: string;
    excludeId?: string;
  }): Observable<ProfessionalIdentityCheckResult> {
    let httpParams = new HttpParams();

    if (params.documentType) {
      httpParams = httpParams.set('documentType', params.documentType);
    }
    if (params.documentNumber) {
      httpParams = httpParams.set('documentNumber', params.documentNumber);
    }
    if (params.cuil) {
      httpParams = httpParams.set('cuil', params.cuil);
    }
    if (params.excludeId) {
      httpParams = httpParams.set('excludeId', params.excludeId);
    }

    return this.http.get<ProfessionalIdentityCheckResult>(`${this.baseUrl}/check-identity`, {
      params: httpParams,
    });
  }
}
