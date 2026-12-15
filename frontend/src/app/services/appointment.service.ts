import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  Appointment,
  AppointmentCreatePayload,
  AppointmentListPage,
  AppointmentListParams,
  AppointmentPatchPayload,
  AppointmentTransitionPayload,
} from '../models/appointment';

@Injectable({
  providedIn: 'root',
})
export class AppointmentService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.backendApiUrl}/v1/appointments`;

  list(params: AppointmentListParams = {}): Observable<AppointmentListPage> {
    let httpParams = new HttpParams();
    if (params.from) {
      httpParams = httpParams.set('from', params.from);
    }
    if (params.to) {
      httpParams = httpParams.set('to', params.to);
    }
    if (params.professionalId) {
      httpParams = httpParams.set('professionalId', params.professionalId);
    }
    if (params.specialtyId) {
      httpParams = httpParams.set('specialtyId', params.specialtyId);
    }
    if (params.patientId) {
      httpParams = httpParams.set('patientId', params.patientId);
    }
    if (params.status) {
      httpParams = httpParams.set('status', params.status);
    }
    if (params.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.limit) {
      httpParams = httpParams.set('limit', String(params.limit));
    }

    return this.http.get<AppointmentListPage>(this.apiUrl, { params: httpParams });
  }

  getById(id: string): Observable<Appointment> {
    return this.http.get<Appointment>(`${this.apiUrl}/${id}`);
  }

  create(payload: AppointmentCreatePayload): Observable<Appointment> {
    return this.http.post<Appointment>(this.apiUrl, payload);
  }

  patch(id: string, payload: AppointmentPatchPayload): Observable<Appointment> {
    return this.http.patch<Appointment>(`${this.apiUrl}/${id}`, payload);
  }

  transition(id: string, payload: AppointmentTransitionPayload): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.apiUrl}/${id}/transitions`, payload);
  }
}
