import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { validateOpeningHours } from './institution-schedule.validators';

@Component({
  selector: 'app-institution',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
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
  private readonly formBuilder = inject(FormBuilder);
  private readonly institutionService = inject(InstitutionService);
  private readonly userService = inject(UserService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    address: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(200)]],
    phone: [
      '',
      [Validators.required, Validators.pattern(/^[+\d\s().-]{5,30}$/)],
    ],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });

  institution: Institution | null = null;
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

  loadInstitution(): void {
    if (!this.hasInstitution) {
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.institutionService.getMyInstitution().subscribe({
      next: (institution) => {
        this.institution = institution;
        this.form.reset({
          name: institution.name,
          address: institution.address,
          phone: institution.phone,
          email: institution.email,
        });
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
    if (
      !this.isAdmin ||
      this.isSaving ||
      !this.hasInstitution ||
      this.form.invalid ||
      this.openingHoursError
    ) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving = true;
    const contact = this.form.getRawValue();
    this.institutionService
      .patchMyInstitution({
        name: contact.name.trim(),
        address: contact.address.trim(),
        phone: contact.phone.trim(),
        email: contact.email.trim(),
        openingHours: this.openingHours,
      })
      .subscribe({
        next: (institution) => {
          this.institution = institution;
          this.openingHours = institution.openingHours.map((slot) => ({ ...slot }));
          this.form.reset({
            name: institution.name,
            address: institution.address,
            phone: institution.phone,
            email: institution.email,
          });
          this.isSaving = false;
          this.toast.show(this.translate.instant('INSTITUTION.SAVE_SUCCESS'), 'ok');
        },
        error: (error: HttpErrorResponse) => {
          this.isSaving = false;
          this.toast.show(this.translate.instant(httpErrorMessageKey(error, 'institution')), 'err');
        },
      });
  }

  onOpeningHoursChange(slots: ScheduleSlot[]): void {
    this.openingHours = slots;
  }

  get openingHoursError(): string {
    const error = validateOpeningHours(this.openingHours);
    return error ? `INSTITUTION.SCHEDULE_${error.toUpperCase()}` : '';
  }
}
