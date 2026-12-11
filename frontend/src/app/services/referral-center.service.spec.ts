import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { ReferralCenterService } from './referral-center.service';

describe('ReferralCenterService', () => {
  let service: ReferralCenterService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReferralCenterService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists active internal centers', () => {
    service.getCenters(true).subscribe();

    const request = httpMock.expectOne(`${environment.backendApiUrl}/centers?active=true`);
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('creates, updates and deactivates an internal center', () => {
    const payload = {
      name: 'Centro',
      address: 'Calle 1',
      city: 'La Plata',
      services: ['Clínica'],
    };

    service.createCenter(payload).subscribe();
    httpMock.expectOne(`${environment.backendApiUrl}/centers`).flush({ id: 'center-1' });

    service.updateCenter('center-1', { name: 'Centro editado' }).subscribe();
    const patch = httpMock.expectOne(`${environment.backendApiUrl}/centers/center-1`);
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ id: 'center-1' });

    service.deactivateCenter('center-1').subscribe();
    const deleteRequest = httpMock.expectOne(`${environment.backendApiUrl}/centers/center-1`);
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush({ id: 'center-1', active: false });
  });
});
