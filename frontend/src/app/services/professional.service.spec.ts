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
});
