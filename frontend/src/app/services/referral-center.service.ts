import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { ReferralCenter, ReferralCenterPayload } from '../models/referral-center';

@Injectable({
  providedIn: 'root',
})
export class ReferralCenterService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.backendApiUrl}/centers`;

  getCenters(active?: boolean): Observable<ReferralCenter[]> {
    let params = new HttpParams();
    if (active !== undefined) {
      params = params.set('active', String(active));
    }
    return this.http.get<ReferralCenter[]>(this.apiUrl, { params });
  }

  createCenter(payload: ReferralCenterPayload): Observable<ReferralCenter> {
    return this.http.post<ReferralCenter>(this.apiUrl, payload);
  }

  updateCenter(id: string, payload: Partial<ReferralCenterPayload>): Observable<ReferralCenter> {
    return this.http.patch<ReferralCenter>(`${this.apiUrl}/${id}`, payload);
  }

  deactivateCenter(id: string): Observable<ReferralCenter> {
    return this.http.delete<ReferralCenter>(`${this.apiUrl}/${id}`);
  }
}
