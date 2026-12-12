import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { ClinicalRecordService } from './clinical-record.service';

describe('ClinicalRecordService', () => {
  let service: ClinicalRecordService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ClinicalRecordService],
    });
    service = TestBed.inject(ClinicalRecordService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('lista registros paginados del paciente', () => {
    service.list('patient-1', 'cursor-1').subscribe();
    const request = http.expectOne(
      (req) =>
        req.url.endsWith('/v1/patients/patient-1/clinical-records') &&
        req.params.get('cursor') === 'cursor-1',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ items: [], nextCursor: null });
  });
  it('crea registros sin exigir turno', () => {
    service.create('patient-1', { type: 'antecedent', content: 'Alergia' }).subscribe();
    const request = http.expectOne(
      `${environment.backendApiUrl}/v1/patients/patient-1/clinical-records`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ type: 'antecedent', content: 'Alergia' });
    request.flush({ id: 'record-1' });
  });
  it('sube binario con MIME y nombre sin URLs públicas', () => {
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'informe.pdf', {
      type: 'application/pdf',
    });
    service.upload('patient-1', 'record-1', file).subscribe();
    const request = http.expectOne(
      `${environment.backendApiUrl}/v1/patients/patient-1/clinical-records/record-1/attachments`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('X-File-Name')).toBe('informe.pdf');
    request.flush({ id: 'attachment-1' });
  });
});
