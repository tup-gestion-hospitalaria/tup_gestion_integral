import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { forkJoin } from 'rxjs';

import { httpErrorMessageKey } from '../../core/http-error-message';
import { Institution } from '../../models/institution';
import { Professional } from '../../models/professional';
import { ScheduleSlot } from '../../models/schedule';
import { Specialty } from '../../models/specialty';
import { UserProfile } from '../../models/user';
import { InstitutionService } from '../../services/institution.service';
import { ProfessionalService } from '../../services/professional.service';
import { SpecialtyService } from '../../services/specialty.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ScheduleEditor } from '../../shared/schedule-editor';
import { UiState } from '../../shared/ui-state';

type FormMode = 'create' | 'edit';

@Component({
  selector: 'app-professional-form-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    TranslateModule,
    ScheduleEditor,
    UiState,
  ],
  templateUrl: './professional-form-page.html',
  styleUrl: './professional-form-page.css',
})
export class ProfessionalFormPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly professionalService = inject(ProfessionalService);
  private readonly specialtyService = inject(SpecialtyService);
  private readonly institutionService = inject(InstitutionService);
  private readonly userService = inject(UserService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(AppToastService);

  mode: FormMode = 'create';
  professionalId = '';
  specialties: Specialty[] = [];
  linkableUsers: UserProfile[] = [];
  institution: Institution | null = null;
  availability: ScheduleSlot[] = [];

  form: FormGroup = this.buildForm();
  isLoading = false;
  isSaving = false;
  loadErrorKey = '';

  ngOnInit(): void {
    this.mode = this.route.snapshot.data['mode'] as FormMode;
    if (this.mode === 'edit') {
      this.professionalId = this.route.snapshot.paramMap.get('id') ?? '';
    }

    this.specialtyService.listSpecialties(true).subscribe({
      next: (specialties) => {
        this.specialties = specialties;
      },
    });

    forkJoin({
      me: this.userService.getMe(),
      users: this.userService.listUsers(),
      professionals: this.professionalService.getProfessionals({ page: 1, limit: 50 }),
    }).subscribe({
      next: ({ me, users, professionals }) => {
        const institutionId = me.institutionId ?? null;
        const linkedUserIds = new Set(
          professionals.items
            .filter((item) => item.id !== this.professionalId && item.userId)
            .map((item) => item.userId as string),
        );

        this.linkableUsers = users.filter((user) => {
          if (user.status !== 'approved' || !user.active) {
            return false;
          }

          if (institutionId && user.institutionId && user.institutionId !== institutionId) {
            return false;
          }

          if (linkedUserIds.has(user.uid)) {
            return false;
          }

          return true;
        });
      },
      error: () => {
        this.linkableUsers = [];
      },
    });

    this.institutionService.getMyInstitution().subscribe({
      next: (institution) => {
        this.institution = institution;
      },
    });

    if (this.mode === 'edit') {
      this.loadProfessional();
    }
  }

  private buildForm(): FormGroup {
    return this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      licenseNumber: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      specialtyIds: [[] as string[]],
      userId: [null as string | null],
      active: [true],
    });
  }

  private loadProfessional(): void {
    this.isLoading = true;
    this.professionalService.getProfessional(this.professionalId).subscribe({
      next: (professional: Professional) => {
        this.form.patchValue({
          firstName: professional.firstName,
          lastName: professional.lastName,
          licenseNumber: professional.licenseNumber,
          email: professional.email,
          phone: professional.phone,
          specialtyIds: professional.specialtyIds,
          userId: professional.userId,
          active: professional.active,
        });
        this.availability = professional.availability.map((slot) => ({ ...slot }));
        this.isLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.loadErrorKey = httpErrorMessageKey(error, 'professionals');
        this.isLoading = false;
      },
    });
  }

  save(): void {
    if (this.form.invalid || this.isSaving) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving = true;
    const payload = {
      ...this.form.getRawValue(),
      availability: this.availability,
    };

    const request$ =
      this.mode === 'create'
        ? this.professionalService.createProfessional(payload)
        : this.professionalService.replaceProfessional(this.professionalId, payload);

    request$.subscribe({
      next: (professional) => {
        this.isSaving = false;
        this.toast.show(this.translate.instant('PROFESSIONALS.SAVE_SUCCESS'), 'ok');
        this.router.navigate(['/profesionales', professional.id]);
      },
      error: (error: HttpErrorResponse) => {
        this.isSaving = false;
        this.toast.show(this.translate.instant(httpErrorMessageKey(error, 'professionals')), 'err');
      },
    });
  }
}
