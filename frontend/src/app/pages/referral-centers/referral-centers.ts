import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { Healthsite } from '../../models/healthsite';
import { ReferralCenter, ReferralCenterPayload } from '../../models/referral-center';
import { ItemsService } from '../../services/items.service';
import { ReferralCenterService } from '../../services/referral-center.service';
import { UserService } from '../../services/user.service';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { UiState } from '../../shared/ui-state';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';

@Component({
  selector: 'app-referral-centers',
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatInputModule,
    MatSelectModule,
    TranslateModule,
    UiState,
  ],
  templateUrl: './referral-centers.html',
  styleUrl: './referral-centers.css',
})
export class ReferralCenters implements OnInit {
  private readonly itemsService = inject(ItemsService);
  private readonly centerService = inject(ReferralCenterService);
  private readonly userService = inject(UserService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(AppToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  healthsites: Healthsite[] = [];
  filteredHealthsites: Healthsite[] = [];
  centers: ReferralCenter[] = [];
  filteredCenters: ReferralCenter[] = [];

  filterText = '';
  selectedType = 'all';
  selectedCity = 'all';
  selectedSource: 'all' | 'internal' | 'external' = 'all';

  availableTypes: string[] = [];
  availableCities: string[] = [];

  isLoading = true;
  hasLoadError = false;
  isAdmin = false;
  isSavingCenter = false;
  editingCenterId: string | null = null;
  centerDraft: ReferralCenterPayload = this.emptyCenterDraft();
  servicesText = '';

  ngOnInit(): void {
    this.userService.getMe().subscribe({
      next: (profile) => (this.isAdmin = profile.role === 'admin'),
      error: () => (this.isAdmin = false),
    });
    this.loadCatalog(false);
  }

  retryLoad(): void {
    this.loadCatalog(true);
  }

  emptyStateKey(): string {
    return this.isCatalogEmpty() ? 'REFERRAL_CENTERS.EMPTY' : 'REFERRAL_CENTERS.NO_RESULTS';
  }

  isCatalogEmpty(): boolean {
    return (
      !this.isLoading &&
      !this.hasLoadError &&
      this.filteredHealthsites.length === 0 &&
      this.filteredCenters.length === 0
    );
  }

  hasFilteredResults(): boolean {
    return (
      !this.isLoading &&
      !this.hasLoadError &&
      (this.healthsites.length > 0 || this.centers.length > 0) &&
      this.filteredHealthsites.length === 0 &&
      this.filteredCenters.length === 0
    );
  }

  startCreateCenter(): void {
    this.editingCenterId = null;
    this.centerDraft = this.emptyCenterDraft();
    this.servicesText = '';
  }

  editCenter(center: ReferralCenter): void {
    this.editingCenterId = center.id;
    this.centerDraft = {
      name: center.name,
      address: center.address,
      city: center.city,
      phone: center.phone,
      email: center.email,
      services: [...center.services],
    };
    this.servicesText = center.services.join(', ');
  }

  cancelCenterEdit(): void {
    this.startCreateCenter();
  }

  saveCenter(): void {
    if (this.isSavingCenter) {
      return;
    }

    const payload: ReferralCenterPayload = {
      name: this.centerDraft.name.trim(),
      address: this.centerDraft.address.trim(),
      city: this.centerDraft.city.trim(),
      phone: this.centerDraft.phone?.trim(),
      email: this.centerDraft.email?.trim(),
      services: this.servicesText
        .split(',')
        .map((service) => service.trim())
        .filter(Boolean),
    };

    if (!payload.name || !payload.address || !payload.city) {
      this.toast.show(this.translate.instant('REFERRAL_CENTERS.FORM_REQUIRED'), 'err');
      return;
    }

    this.isSavingCenter = true;
    const request$ = this.editingCenterId
      ? this.centerService.updateCenter(this.editingCenterId, payload)
      : this.centerService.createCenter(payload);

    request$.subscribe({
      next: (saved) => {
        this.centers = this.editingCenterId
          ? this.centers.map((center) => (center.id === saved.id ? saved : center))
          : [...this.centers, saved].sort((left, right) => left.name.localeCompare(right.name));
        this.applyFilters();
        this.isSavingCenter = false;
        this.startCreateCenter();
        this.toast.show(this.translate.instant('REFERRAL_CENTERS.SAVE_SUCCESS'), 'ok');
      },
      error: () => {
        this.isSavingCenter = false;
        this.toast.show(this.translate.instant('REFERRAL_CENTERS.SAVE_ERROR'), 'err');
      },
    });
  }

  deactivateCenter(center: ReferralCenter): void {
    this.confirmDialog
      .open({
        titleKey: 'REFERRAL_CENTERS.DELETE_TITLE',
        messageKey: 'REFERRAL_CENTERS.DELETE_MESSAGE',
        messageParams: { name: center.name },
        confirmKey: 'REFERRAL_CENTERS.DELETE_CONFIRM',
        cancelKey: 'COMMON.CANCEL',
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        this.centerService.deactivateCenter(center.id).subscribe({
          next: () => {
            this.centers = this.centers.filter((item) => item.id !== center.id);
            this.applyFilters();
            this.toast.show(this.translate.instant('REFERRAL_CENTERS.DELETE_SUCCESS'), 'ok');
          },
          error: () =>
            this.toast.show(this.translate.instant('REFERRAL_CENTERS.DELETE_ERROR'), 'err'),
        });
      });
  }

  private loadCatalog(refresh: boolean): void {
    this.isLoading = true;
    this.hasLoadError = false;

    forkJoin({
      healthsites: this.itemsService.getHealthsites({ refresh }),
      centers: this.centerService.getCenters(true),
    }).subscribe({
      next: ({ healthsites, centers }) => {
        this.healthsites = healthsites;
        this.centers = centers;

        this.availableTypes = [
          ...new Set(healthsites.map((healthsite) => healthsite.type).filter((type) => type)),
        ].sort();

        this.availableCities = [
          ...new Set(
            [
              ...healthsites.map((healthsite) => healthsite.city),
              ...centers.map((center) => center.city),
            ].filter((city) => city),
          ),
        ].sort();

        this.applyFilters();
        this.isLoading = false;
      },
      error: () => {
        this.healthsites = [];
        this.centers = [];
        this.filteredHealthsites = [];
        this.filteredCenters = [];
        this.availableTypes = [];
        this.availableCities = [];
        this.hasLoadError = true;
        this.isLoading = false;
      },
    });
  }

  applyFilters(): void {
    const text = this.filterText.toLowerCase().trim();

    this.filteredHealthsites =
      this.selectedSource === 'internal'
        ? []
        : this.healthsites.filter((healthsite) => {
            const matchesText =
              healthsite.name.toLowerCase().includes(text) ||
              healthsite.city.toLowerCase().includes(text) ||
              healthsite.address.toLowerCase().includes(text);

            const matchesType =
              this.selectedType === 'all' || healthsite.type === this.selectedType;

            const matchesCity =
              this.selectedCity === 'all' || healthsite.city === this.selectedCity;

            return matchesText && matchesType && matchesCity;
          });

    this.filteredCenters =
      this.selectedSource === 'external'
        ? []
        : this.centers.filter((center) => {
            const matchesText =
              center.name.toLowerCase().includes(text) ||
              center.city.toLowerCase().includes(text) ||
              center.address.toLowerCase().includes(text) ||
              center.services.some((service) => service.toLowerCase().includes(text));

            const matchesCity = this.selectedCity === 'all' || center.city === this.selectedCity;

            return matchesText && matchesCity;
          });
  }

  translateType(type: string): string {
    const keyByType: Record<string, string> = {
      pharmacy: 'REFERRAL_CENTERS.TYPE_PHARMACY',
      clinic: 'REFERRAL_CENTERS.TYPE_CLINIC',
      hospital: 'REFERRAL_CENTERS.TYPE_HOSPITAL',
      doctors: 'REFERRAL_CENTERS.TYPE_DOCTORS',
      dentist: 'REFERRAL_CENTERS.TYPE_DENTIST',
      laboratory: 'REFERRAL_CENTERS.TYPE_LABORATORY',
      healthcare: 'REFERRAL_CENTERS.TYPE_HEALTHCARE',
    };

    const key = keyByType[type.toLowerCase()];
    return key ? this.translate.instant(key) : type;
  }

  private emptyCenterDraft(): ReferralCenterPayload {
    return {
      name: '',
      address: '',
      city: '',
      phone: '',
      email: '',
      services: [],
    };
  }
}
