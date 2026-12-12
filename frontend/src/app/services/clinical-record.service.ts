import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  ClinicalAttachment,
  ClinicalRecord,
  ClinicalRecordCreate,
  ClinicalRecordPage,
} from '../models/clinical-record';

@Injectable({ providedIn: 'root' })
export class ClinicalRecordService {
  private readonly http = inject(HttpClient);
  private base(patientId: string) {
    return `${environment.backendApiUrl}/v1/patients/${encodeURIComponent(patientId)}/clinical-records`;
  }
  list(patientId: string, cursor?: string | null): Observable<ClinicalRecordPage> {
    let params = new HttpParams().set('limit', '20');
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<ClinicalRecordPage>(this.base(patientId), { params });
  }
  create(patientId: string, payload: ClinicalRecordCreate): Observable<ClinicalRecord> {
    return this.http.post<ClinicalRecord>(this.base(patientId), payload);
  }
  upload(patientId: string, recordId: string, file: File): Observable<ClinicalAttachment> {
    return this.http.post<ClinicalAttachment>(
      `${this.base(patientId)}/${recordId}/attachments`,
      file,
      { headers: { 'Content-Type': file.type, 'X-File-Name': file.name } },
    );
  }
  download(
    patientId: string,
    recordId: string,
    attachmentId: string,
    preview = false,
  ): Observable<Blob> {
    return this.http.get(
      `${this.base(patientId)}/${recordId}/attachments/${attachmentId}/${preview ? 'preview' : 'download'}`,
      { responseType: 'blob' },
    );
  }
}
