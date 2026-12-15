import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import {
  Patient,
  PatientListParams,
  PatientPage,
  PatientReplacePayload,
  PatientWritePayload,
} from '../models/patient';

@Injectable({
  providedIn: 'root',
})
export class PatientService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.backendApiUrl}/patients`;

  getPatients(params: PatientListParams = {}): Observable<PatientPage> {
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
    if (params.sort) {
      httpParams = httpParams.set('sort', params.sort);
    }
    if (params.order) {
      httpParams = httpParams.set('order', params.order);
    }
    if (params.active !== undefined) {
      httpParams = httpParams.set('active', String(params.active));
    }
    if (params.includeDeleted) {
      httpParams = httpParams.set('includeDeleted', 'true');
    }

    return this.http.get<PatientPage>(this.apiUrl, { params: httpParams });
  }

  getPatientsByIds(ids: string[]): Observable<Map<string, Patient>> {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) {
      return of(new Map());
    }

    return this.getPatients({ page: 1, limit: 50, active: true }).pipe(
      catchError(() => of({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })),
      switchMap((page) => {
        const found = new Map<string, Patient>();
        const wanted = new Set(unique);
        for (const patient of page.items) {
          if (wanted.has(patient.id)) {
            found.set(patient.id, patient);
          }
        }
        const missing = unique.filter((id) => !found.has(id));
        if (missing.length === 0) {
          return of(found);
        }
        return forkJoin(
          missing.map((id) =>
            this.getPatient(id).pipe(
              map((patient) => ({ id, patient })),
              catchError(() => of({ id, patient: null as Patient | null })),
            ),
          ),
        ).pipe(
          map((entries) => {
            for (const entry of entries) {
              if (entry.patient) {
                found.set(entry.id, entry.patient);
              }
            }
            return found;
          }),
        );
      }),
    );
  }

  getPatient(id: string, options: { includeDeleted?: boolean } = {}): Observable<Patient> {
    let params = new HttpParams();
    if (options.includeDeleted) {
      params = params.set('includeDeleted', 'true');
    }
    return this.http.get<Patient>(`${this.apiUrl}/${id}`, { params });
  }

  createPatient(payload: PatientWritePayload): Observable<Patient> {
    return this.http.post<Patient>(this.apiUrl, payload);
  }

  replacePatient(id: string, payload: PatientReplacePayload): Observable<Patient> {
    return this.http.put<Patient>(`${this.apiUrl}/${id}`, payload);
  }

  deactivatePatient(id: string, version: number): Observable<void> {
    const params = new HttpParams().set('version', String(version));
    return this.http.delete<void>(`${this.apiUrl}/${id}`, { params });
  }

  restorePatient(id: string, version: number): Observable<Patient> {
    return this.http.post<Patient>(`${this.apiUrl}/${id}/restore`, { version });
  }
}
