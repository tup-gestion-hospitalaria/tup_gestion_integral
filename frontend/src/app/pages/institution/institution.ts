import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { httpErrorMessageKey } from '../../core/http-error-message';
import { Institution } from '../../models/institution';
import { ScheduleSlot } from '../../models/schedule';
import { InstitutionService } from '../../services/institution.service';
import { UserService } from '../../services/user.service';
import { ScheduleEditor } from '../../shared/schedule-editor';
import { AppToastService } from '../../shared/app-toast.service';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-institution',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatInputModule,
    MatButtonModule,
    TranslateModule,
    ScheduleEditor,
    UiState,
  ],
  templateUrl: './institution.html',
  styleUrl: './institution.css',
})
export class InstitutionPage implements OnInit {
  private readonly institutionService = inject(InstitutionService);
  private readonly userService = inject(UserService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  institution: Institution | null = null;
  name = '';
  openingHours: ScheduleSlot[] = [];
  isAdmin = false;
  hasInstitution = false;
  isLoading = true;
  isSaving = false;
  errorMessage = '';

  ngOnInit(): void {
    this.userService.getMe().subscribe({
      next: (profile) => {
        this.isAdmin = profile.role === 'admin';
        this.hasInstitution = Boolean(profile.institutionId);
        this.loadInstitution();
      },
      error: () => {
        this.isAdmin = false;
        this.loadInstitution();
      },
    });
  }

  private loadInstitution(): void {
    if (!this.hasInstitution) {
      this.isLoading = false;
      return;
    }

    this.institutionService.getMyInstitution().subscribe({
      next: (institution) => {
        this.institution = institution;
        this.name = institution.name;
        this.openingHours = institution.openingHours.map((slot) => ({ ...slot }));
        this.isLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage = httpErrorMessageKey(error, 'institution');
        this.isLoading = false;
      },
    });
  }

  save(): void {
    if (!this.isAdmin || this.isSaving) {
      return;
    }

    this.isSaving = true;
    const payload = {
      name: this.name.trim(),
      openingHours: this.openingHours,
    };

    const request$ = this.hasInstitution
      ? this.institutionService.patchMyInstitution(payload)
      : this.institutionService.createInstitution(payload);

    request$.subscribe({
      next: (institution) => {
        this.institution = institution;
        this.hasInstitution = true;
        this.isSaving = false;
        this.toast.show(this.translate.instant('INSTITUTION.SAVE_SUCCESS'), 'ok');
      },
      error: (error: HttpErrorResponse) => {
        this.isSaving = false;
        this.toast.show(this.translate.instant(httpErrorMessageKey(error, 'institution')), 'err');
      },
    });
  }
}
