import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { ProfessionalService } from './professional.service';

describe('ProfessionalService', () => {
  let service: ProfessionalService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ProfessionalService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lista profesionales con filtros', () => {
    service
      .getProfessionals({ q: 'ana', specialtyId: 'spec-1', active: true, page: 2, limit: 10 })
      .subscribe();

    const request = httpMock.expectOne(
      (req) => req.url === `${environment.backendApiUrl}/professionals`,
    );
    expect(request.request.params.get('q')).toBe('ana');
    expect(request.request.params.get('specialtyId')).toBe('spec-1');
    expect(request.request.params.get('active')).toBe('true');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('10');
    request.flush({ items: [], page: 2, limit: 10, total: 0, totalPages: 0 });
  });

  it('obtiene un profesional por id', () => {
    service.getProfessional('pro-1').subscribe((professional) => {
      expect(professional.id).toBe('pro-1');
    });

    const request = httpMock.expectOne(`${environment.backendApiUrl}/professionals/pro-1`);
    expect(request.request.method).toBe('GET');
    request.flush({ id: 'pro-1' });
  });

  it('crea un profesional', () => {
    const payload = {
      firstName: 'Ana',
      lastName: 'Lopez',
      documentType: 'DNI' as const,
      documentNumber: '30123456',
      cuil: '27301234568',
      birthDate: '15-03-1990',
      sex: 'F' as const,
      licenseNumber: 'MAT-1',
      licenseJurisdiction: 'Buenos Aires',
      profession: 'medico' as const,
      email: 'ana@example.com',
      phone: '',
    };

    service.createProfessional(payload).subscribe();

    const request = httpMock.expectOne(`${environment.backendApiUrl}/professionals`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ id: 'pro-new', ...payload });
  });

  it('verifica identidad antes del alta', () => {
    service
      .checkIdentity({
        documentType: 'DNI',
        documentNumber: '30123456',
        cuil: '27301234568',
      })
      .subscribe((result) => {
        expect(result.duplicate).toBe(false);
      });

    const request = httpMock.expectOne(
      (req) =>
        req.url === `${environment.backendApiUrl}/professionals/check-identity` &&
        req.params.get('documentType') === 'DNI',
    );
    expect(request.request.method).toBe('GET');
    request.flush({ duplicate: false });
  });

  it('reemplaza un profesional', () => {
    const payload = {
      firstName: 'Ana',
      lastName: 'Gomez',
      documentType: 'DNI' as const,
      documentNumber: '30123456',
      cuil: '27301234568',
      birthDate: '15-03-1990',
      sex: 'F' as const,
      licenseNumber: 'MAT-1',
      licenseJurisdiction: 'Buenos Aires',
      profession: 'medico' as const,
      email: 'ana@example.com',
      phone: '',
      specialtyIds: [],
      userId: null,
      availability: [],
      active: true,
    };

    service.replaceProfessional('pro-1', payload).subscribe();

    const request = httpMock.expectOne(`${environment.backendApiUrl}/professionals/pro-1`);
    expect(request.request.method).toBe('PUT');
    request.flush({ id: 'pro-1', ...payload });
  });

  it('desactiva un profesional', () => {
    service.deactivateProfessional('pro-1').subscribe();

    const request = httpMock.expectOne(`${environment.backendApiUrl}/professionals/pro-1`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ id: 'pro-1', active: false });
  });
});
