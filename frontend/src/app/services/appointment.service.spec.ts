import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { AppointmentService } from './appointment.service';

describe('AppointmentService', () => {
  let service: AppointmentService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AppointmentService],
    });
    service = TestBed.inject(AppointmentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lista turnos con filtros', () => {
    service
      .list({
        from: '2025-01-06',
        to: '2025-01-12',
        professionalId: 'pro-1',
        specialtyId: 'spec-1',
      })
      .subscribe();

    const request = httpMock.expectOne(
      (req) =>
        req.url === `${environment.backendApiUrl}/v1/appointments` &&
        req.params.get('from') === '2025-01-06' &&
        req.params.get('professionalId') === 'pro-1' &&
        req.params.get('specialtyId') === 'spec-1',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
  });

  it('crea un turno', () => {
    service
      .create({
        professionalId: 'pro-1',
        specialtyId: 'specialty-1',
        patientId: 'patient-1',
        startsAt: '2025-01-06T14:00:00.000Z',
        endsAt: '2025-01-06T14:30:00.000Z',
      })
      .subscribe();

    const request = httpMock.expectOne(`${environment.backendApiUrl}/v1/appointments`);
    expect(request.request.method).toBe('POST');
    request.flush({ id: 'a-1', status: 'pending' });
  });
});
