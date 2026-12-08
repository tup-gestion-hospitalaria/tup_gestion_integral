import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import {
  DAYS_OF_WEEK,
  InstitutionSchedule,
  InstitutionSettings,
  InstitutionSettingsPayload,
} from '../models/institution-settings';
import { InstitutionSettingsService } from './institution-settings.service';

function buildEmptySchedule(): InstitutionSchedule {
  return DAYS_OF_WEEK.reduce((acc, day) => {
    acc[day] = { enabled: false, slots: [] };
    return acc;
  }, {} as InstitutionSchedule);
}

describe('InstitutionSettingsService', () => {
  let service: InstitutionSettingsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InstitutionSettingsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('consulta la configuración institucional vigente', async () => {
    const expected: InstitutionSettings = {
      id: 'default',
      name: 'Hospital Central',
      address: 'Av. San Martín 100',
      phone: '+54 11 4000-0000',
      email: 'info@hospital.gob.ar',
      schedule: buildEmptySchedule(),
      configured: true,
      updatedAt: '2026-12-07T19:00:00.000Z',
      updatedBy: 'admin-1',
    };

    const resultPromise = firstValueFrom(service.getInstitutionSettings());
    const req = httpMock.expectOne(`${environment.backendApiUrl}/settings/institution`);
    expect(req.request.method).toBe('GET');
    req.flush(expected);

    expect(await resultPromise).toEqual(expected);
  });

  it('actualiza la configuración institucional mediante PUT', async () => {
    const schedule = buildEmptySchedule();
    schedule.monday = { enabled: true, slots: [{ open: '08:00', close: '16:00' }] };
    const payload: InstitutionSettingsPayload = {
      name: 'Hospital Central',
      address: 'Av. San Martín 100',
      phone: '+54 11 4000-0000',
      email: 'info@hospital.gob.ar',
      schedule,
    };

    const resultPromise = firstValueFrom(service.updateInstitutionSettings(payload));
    const req = httpMock.expectOne(`${environment.backendApiUrl}/settings/institution`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(payload);
    req.flush({
      id: 'default',
      ...payload,
      configured: true,
      updatedAt: '2026-12-07T19:05:00.000Z',
      updatedBy: 'admin-1',
    });

    const saved = await resultPromise;
    expect(saved.configured).toBe(true);
    expect(saved.schedule.monday.slots).toEqual([{ open: '08:00', close: '16:00' }]);
  });
});

