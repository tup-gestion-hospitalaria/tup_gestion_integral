import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { Healthsite } from '../../models/healthsite';
import { ReferralCenter } from '../../models/referral-center';
import { ItemsService } from '../../services/items.service';
import { ReferralCenterService } from '../../services/referral-center.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { ReferralCenters } from './referral-centers';

describe('ReferralCenters', () => {
  const healthsites: Healthsite[] = [
    {
      id: '1',
      name: 'Hospital Norte',
      city: 'La Plata',
      address: 'Calle 50',
      type: 'hospital',
      latitude: null,
      longitude: null,
      googleMapsUrl: null,
    },
    {
      id: '2',
      name: 'Farmacia Sur',
      city: 'Berisso',
      address: 'Av. 9',
      type: 'pharmacy',
      latitude: null,
      longitude: null,
      googleMapsUrl: null,
    },
  ];
  const centers: ReferralCenter[] = [
    {
      id: 'center-1',
      institutionId: 'inst-a',
      name: 'Centro Interno',
      city: 'La Plata',
      address: 'Calle 7',
      phone: '',
      email: '',
      services: ['Clínica'],
      active: true,
      createdAt: '2024-01-01T00:00:00.000Z',
      createdBy: 'admin',
      updatedAt: '2024-01-01T00:00:00.000Z',
      updatedBy: 'admin',
    },
  ];

  let getHealthsites: ReturnType<typeof vi.fn>;
  let getCenters: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getHealthsites = vi.fn();
    getCenters = vi.fn().mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ItemsService, useValue: { getHealthsites } },
        { provide: ReferralCenterService, useValue: { getCenters } },
        { provide: UserService, useValue: { getMe: () => of({ role: 'admin' }) } },
        { provide: AppToastService, useValue: { show: vi.fn() } },
        { provide: ConfirmDialogService, useValue: { open: () => of(false) } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
  });

  it('marks load error when the service fails', () => {
    getHealthsites.mockReturnValue(throwError(() => new Error('network')));

    const component = TestBed.runInInjectionContext(() => new ReferralCenters());
    component.ngOnInit();

    expect(component.hasLoadError).toBe(true);
    expect(component.isLoading).toBe(false);
    expect(component.healthsites).toEqual([]);
  });

  it('retries with refresh after a failure', () => {
    getHealthsites
      .mockReturnValueOnce(throwError(() => new Error('network')))
      .mockReturnValueOnce(of(healthsites));

    const component = TestBed.runInInjectionContext(() => new ReferralCenters());
    component.ngOnInit();
    component.retryLoad();

    expect(getHealthsites).toHaveBeenLastCalledWith({ refresh: true });
    expect(component.hasLoadError).toBe(false);
    expect(component.healthsites).toEqual(healthsites);
  });

  it('distinguishes empty catalog from filtered results', () => {
    getHealthsites.mockReturnValue(of([]));

    const component = TestBed.runInInjectionContext(() => new ReferralCenters());
    component.ngOnInit();

    expect(component.isCatalogEmpty()).toBe(true);
    expect(component.hasFilteredResults()).toBe(false);
  });

  it('combines internal and external catalogs and filters by source', () => {
    getHealthsites.mockReturnValue(of(healthsites));
    getCenters.mockReturnValue(of(centers));

    const component = TestBed.runInInjectionContext(() => new ReferralCenters());
    component.ngOnInit();

    component.selectedSource = 'internal';
    component.applyFilters();
    expect(component.filteredCenters.map((item) => item.id)).toEqual(['center-1']);
    expect(component.filteredHealthsites).toEqual([]);

    component.selectedSource = 'external';
    component.applyFilters();
    expect(component.filteredCenters).toEqual([]);
    expect(component.filteredHealthsites).toHaveLength(2);
  });

  it('filters by name, city, address and type', () => {
    getHealthsites.mockReturnValue(of(healthsites));

    const component = TestBed.runInInjectionContext(() => new ReferralCenters());
    component.ngOnInit();

    component.filterText = 'berisso';
    component.applyFilters();
    expect(component.filteredHealthsites.map((item) => item.id)).toEqual(['2']);

    component.filterText = 'calle 50';
    component.applyFilters();
    expect(component.filteredHealthsites.map((item) => item.id)).toEqual(['1']);

    component.filterText = '';
    component.selectedType = 'pharmacy';
    component.applyFilters();
    expect(component.filteredHealthsites.map((item) => item.id)).toEqual(['2']);

    component.selectedType = 'all';
    component.selectedCity = 'La Plata';
    component.applyFilters();
    expect(component.filteredHealthsites.map((item) => item.id)).toEqual(['1']);

    component.selectedCity = 'all';
    component.filterText = 'inexistente';
    component.applyFilters();
    expect(component.hasFilteredResults()).toBe(true);
  });
});
