import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import { Patient, PatientPage } from '../models/patient';
import { PatientService } from './patient.service';

describe('PatientService', () => {
  let service: PatientService;
  let httpMock: HttpTestingController;

  const samplePatient: Patient = {
    id: 'p-1',
    fullName: 'Jane',
    lastName: 'Doe',
    documentNumber: '30123456',
    birthDate: '15-03-1990',
    email: 'jane@example.com',
    phone: '',
    contactPreference: '',
    contactHours: '',
    city: 'La Plata',
    country: 'Argentina',
    privateCare: false,
    insuranceName: 'OSDE',
    affiliateNumber: '123456',
    plan: '',
    picture: 'https://example.com/jane.jpg',
    active: true,
    version: 1,
  };

  const samplePayload = {
    fullName: 'Jane',
    lastName: 'Doe',
    documentNumber: '30123456',
    birthDate: '15-03-1990',
    email: 'jane@example.com',
    phone: '',
    contactPreference: '',
    contactHours: '',
    city: 'La Plata',
    country: 'Argentina',
    privateCare: false,
    insuranceName: 'OSDE',
    affiliateNumber: '123456',
    plan: '',
    picture: 'https://example.com/jane.jpg',
    active: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(PatientService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches paginated patients from the backend API', async () => {
    const page: PatientPage = {
      items: [samplePatient],
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    };

    const resultPromise = firstValueFrom(
      service.getPatients({ page: 1, q: 'jane', sort: 'fullName', order: 'asc' }),
    );

    const req = httpMock.expectOne((request) => {
      return (
        request.url === `${environment.backendApiUrl}/patients` &&
        request.params.get('page') === '1' &&
        request.params.get('q') === 'jane' &&
        request.params.get('sort') === 'fullName' &&
        request.params.get('order') === 'asc'
      );
    });
    expect(req.request.method).toBe('GET');
    req.flush(page);

    expect(await resultPromise).toEqual(page);
  });

  it('resolves several patient ids with one list request when they are on the first page', async () => {
    const resultPromise = firstValueFrom(service.getPatientsByIds(['p-1', 'p-2']));

    const req = httpMock.expectOne(
      (request) =>
        request.url === `${environment.backendApiUrl}/patients` &&
        request.params.get('page') === '1' &&
        request.params.get('limit') === '50',
    );
    req.flush({
      items: [samplePatient, { ...samplePatient, id: 'p-2', fullName: 'John' }],
      page: 1,
      limit: 50,
      total: 2,
      totalPages: 1,
    });

    const result = await resultPromise;
    expect([...result.keys()].sort()).toEqual(['p-1', 'p-2']);
    httpMock.expectNone((request) => request.url.includes('/patients/p-'));
  });

  it('fetches a patient by id', async () => {
    const resultPromise = firstValueFrom(service.getPatient('p-1'));

    const req = httpMock.expectOne(`${environment.backendApiUrl}/patients/p-1`);
    expect(req.request.method).toBe('GET');
    req.flush(samplePatient);

    expect(await resultPromise).toEqual(samplePatient);
  });

  it('creates a patient', async () => {
    const resultPromise = firstValueFrom(service.createPatient(samplePayload));

    const req = httpMock.expectOne(`${environment.backendApiUrl}/patients`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(samplePayload);
    req.flush(samplePatient);

    expect(await resultPromise).toEqual(samplePatient);
  });

  it('replaces a patient', async () => {
    const payload = {
      ...samplePayload,
      active: false,
      version: 2,
    };

    const resultPromise = firstValueFrom(service.replacePatient('p-1', payload));

    const req = httpMock.expectOne(`${environment.backendApiUrl}/patients/p-1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(payload);
    req.flush({ ...samplePatient, ...payload, version: 3 });

    const result = await resultPromise;
    expect(result.version).toBe(3);
  });

  it('deactivates a patient', async () => {
    const resultPromise = firstValueFrom(service.deactivatePatient('p-1', 2));

    const req = httpMock.expectOne(
      (request) =>
        request.url === `${environment.backendApiUrl}/patients/p-1` &&
        request.params.get('version') === '2',
    );
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(await resultPromise).toBeNull();
  });

  it('restores a patient with its version', async () => {
    const resultPromise = firstValueFrom(service.restorePatient('p-1', 2));

    const req = httpMock.expectOne(`${environment.backendApiUrl}/patients/p-1/restore`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ version: 2 });
    req.flush({ ...samplePatient, active: true, version: 3 });

    expect((await resultPromise).version).toBe(3);
  });
});
