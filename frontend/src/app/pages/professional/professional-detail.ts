import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { httpErrorMessageKey } from '../../core/http-error-message';
import { primarySpecialtyName } from '../../core/professional-display';
import { Institution } from '../../models/institution';
import { Professional } from '../../models/professional';
import { Specialty } from '../../models/specialty';
import { InstitutionService } from '../../services/institution.service';
import { ProfessionalService } from '../../services/professional.service';
import { SpecialtyService } from '../../services/specialty.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { ScheduleEditor } from '../../shared/schedule-editor';
import { ProfessionalIdentityBlock } from '../../shared/professional-identity-block';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-professional-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatButtonModule,
    TranslateModule,
    ScheduleEditor,
    UiState,
    ProfessionalIdentityBlock,
  ],
  templateUrl: './professional-detail.html',
  styleUrl: './professional-detail.css',
})
export class ProfessionalDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly professionalService = inject(ProfessionalService);
  private readonly specialtyService = inject(SpecialtyService);
  private readonly institutionService = inject(InstitutionService);
  private readonly userService = inject(UserService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(AppToastService);

  professional: Professional | null = null;
  institution: Institution | null = null;
  specialties: Specialty[] = [];
  isAdmin = false;
  isLoading = true;
  isDeactivating = false;
  errorMessageKey = '';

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

    this.institutionService.getMyInstitution().subscribe({
      next: (institution) => {
        this.institution = institution;
      },
    });

    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.professionalService.getProfessional(id).subscribe({
      next: (professional) => {
        this.professional = professional;
        this.isLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey = httpErrorMessageKey(error, 'professionals');
        this.isLoading = false;
      },
    });
  }

  primarySpecialty(): string {
    if (!this.professional) {
      return '—';
    }
    return primarySpecialtyName(this.professional, this.specialties);
  }

  professionLabel(): string {
    if (!this.professional?.profession) {
      return '—';
    }

    return this.translate.instant(
      `PROFESSIONALS.PROFESSION_${this.professional.profession.toUpperCase()}`,
    );
  }

  documentLabel(): string {
    if (!this.professional?.documentType || !this.professional.documentNumber) {
      return '—';
    }

    return `${this.professional.documentType} ${this.professional.documentNumber}`;
  }

  specialtyNames(): string {
    if (!this.professional) {
      return '';
    }

    const labels = this.professional.specialtyIds
      .map((id) => this.specialties.find((item) => item.id === id)?.name)
      .filter(Boolean);
    return labels.length ? labels.join(', ') : '—';
  }

  deactivate(): void {
    if (!this.professional || !this.isAdmin || this.isDeactivating) {
      return;
    }

    this.confirmDialog
      .open({
        titleKey: 'PROFESSIONALS.DEACTIVATE_TITLE',
        messageKey: 'PROFESSIONALS.DEACTIVATE_MESSAGE',
        confirmKey: 'PROFESSIONALS.DEACTIVATE_CONFIRM',
      })
      .subscribe((confirmed) => {
        if (!confirmed || !this.professional) {
          return;
        }

        this.isDeactivating = true;
        this.professionalService.deactivateProfessional(this.professional.id).subscribe({
          next: (professional) => {
            this.professional = professional;
            this.isDeactivating = false;
            this.toast.show(this.translate.instant('PROFESSIONALS.DEACTIVATE_SUCCESS'), 'ok');
          },
          error: () => {
            this.isDeactivating = false;
            this.toast.show(this.translate.instant('PROFESSIONALS.DEACTIVATE_ERROR'), 'err');
          },
        });
      });
  }
}
