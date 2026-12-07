import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule } from '@ngx-translate/core';

import { httpErrorMessageKey } from '../../core/http-error-message';
import { Professional } from '../../models/professional';
import { Specialty } from '../../models/specialty';
import { ProfessionalService } from '../../services/professional.service';
import { SpecialtyService } from '../../services/specialty.service';
import { UserService } from '../../services/user.service';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-professionals',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatInputModule,
    MatSelectModule,
    MatCardModule,
    MatButtonModule,
    TranslateModule,
    UiState,
  ],
  templateUrl: './professionals.html',
  styleUrl: './professionals.css',
})
export class Professionals implements OnInit, OnDestroy {
  private readonly professionalService = inject(ProfessionalService);
  private readonly specialtyService = inject(SpecialtyService);
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  professionals: Professional[] = [];
  specialties: Specialty[] = [];
  isAdmin = false;

  filterText = '';
  specialtyFilter = '';
  activeFilter: 'all' | 'active' | 'inactive' = 'all';
  page = 1;
  limit = 20;
  total = 0;
  totalPages = 0;

  newSpecialtyName = '';

  isLoading = true;
  errorMessage = '';
  private searchDebounceId: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.userService.getMe().subscribe({
      next: (profile) => {
        this.isAdmin = profile.role === 'admin';
      },
    });

    this.specialtyService.listSpecialties().subscribe({
      next: (specialties) => {
        this.specialties = specialties;
      },
    });

    this.loadProfessionals();
  }

  ngOnDestroy(): void {
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
  }

  professionalName(professional: Professional): string {
    return `${professional.lastName}, ${professional.firstName}`;
  }

  specialtyNames(professional: Professional): string {
    const labels = professional.specialtyIds
      .map((id) => this.specialties.find((item) => item.id === id)?.name)
      .filter(Boolean);
    return labels.length ? labels.join(', ') : '—';
  }

  onSearchInput(): void {
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }

    this.searchDebounceId = setTimeout(() => {
      this.page = 1;
      this.loadProfessionals();
    }, 300);
  }

  onFiltersChange(): void {
    this.page = 1;
    this.loadProfessionals();
  }

  createProfessional(): void {
    this.router.navigate(['/profesionales/nuevo']);
  }

  openProfessional(professional: Professional): void {
    this.router.navigate(['/profesionales', professional.id]);
  }

  addSpecialty(): void {
    const name = this.newSpecialtyName.trim();
    if (!this.isAdmin || !name) {
      return;
    }

    this.specialtyService.createSpecialty({ name }).subscribe({
      next: (specialty) => {
        this.specialties = [...this.specialties, specialty];
        this.newSpecialtyName = '';
      },
    });
  }

  deactivateSpecialty(specialty: Specialty): void {
    if (!this.isAdmin || !specialty.active) {
      return;
    }

    this.specialtyService.deactivateSpecialty(specialty.id).subscribe({
      next: (updated) => {
        this.specialties = this.specialties.map((item) =>
          item.id === updated.id ? updated : item,
        );
      },
    });
  }

  private loadProfessionals(): void {
    this.isLoading = true;
    this.errorMessage = '';

    const query = this.filterText.trim();
    const params = {
      page: this.page,
      limit: this.limit,
      ...(query ? { q: query } : {}),
      ...(this.specialtyFilter ? { specialtyId: this.specialtyFilter } : {}),
      ...(this.activeFilter === 'active' ? { active: true } : {}),
      ...(this.activeFilter === 'inactive' ? { active: false } : {}),
    };

    this.professionalService.getProfessionals(params).subscribe({
      next: (page) => {
        this.professionals = page.items;
        this.page = page.page;
        this.total = page.total;
        this.totalPages = page.totalPages;
        this.isLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = httpErrorMessageKey(error, 'professionals');
        this.isLoading = false;
      },
    });
  }
}
