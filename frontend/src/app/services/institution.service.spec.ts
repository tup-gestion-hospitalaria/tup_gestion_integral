import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { InstitutionService } from './institution.service';

describe('InstitutionService', () => {
  let service: InstitutionService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InstitutionService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('consulta la institución autenticada', () => {
    service.getMyInstitution().subscribe();
    const request = httpMock.expectOne(`${environment.backendApiUrl}/institutions/me`);
    expect(request.request.method).toBe('GET');
    request.flush({ id: 'inst-a' });
  });

  it('actualiza datos y horarios mediante PATCH', () => {
    const payload = {
      name: 'Hospital Central',
      address: 'Calle 12 345',
      phone: '+54 221 555-0101',
      email: 'contacto@hospital.example',
      openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
    };
    service.patchMyInstitution(payload).subscribe();
    const request = httpMock.expectOne(`${environment.backendApiUrl}/institutions/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(payload);
    request.flush({ id: 'inst-a', ...payload });
  });
});
