import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { Specialty, SpecialtyWritePayload } from '../models/specialty';

@Injectable({
  providedIn: 'root',
})
export class SpecialtyService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.backendApiUrl}/specialties`;

  listSpecialties(active?: boolean): Observable<Specialty[]> {
    let params = new HttpParams();
    if (active !== undefined) {
      params = params.set('active', String(active));
    }
    return this.http.get<Specialty[]>(this.baseUrl, { params });
  }

  createSpecialty(payload: SpecialtyWritePayload): Observable<Specialty> {
    return this.http.post<Specialty>(this.baseUrl, payload);
  }

  updateSpecialty(id: string, payload: Partial<SpecialtyWritePayload>): Observable<Specialty> {
    return this.http.patch<Specialty>(`${this.baseUrl}/${id}`, payload);
  }

  deactivateSpecialty(id: string): Observable<Specialty> {
    return this.http.delete<Specialty>(`${this.baseUrl}/${id}`);
  }
}
