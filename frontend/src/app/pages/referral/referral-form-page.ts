import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { httpErrorMessageKey } from '../../core/http-error-message';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Healthsite } from '../../models/healthsite';
import { Patient } from '../../models/patient';
import { Professional } from '../../models/professional';
import { ReferralCenter } from '../../models/referral-center';
import { ReferralCreatePayload, ReferralPriority } from '../../models/referral';
import { ItemsService } from '../../services/items.service';
import { PatientService } from '../../services/patient.service';
import { ProfessionalService } from '../../services/professional.service';
import { ReferralCenterService } from '../../services/referral-center.service';
import { ReferralService } from '../../services/referral.service';
import { UiState } from '../../shared/ui-state';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-referral-form-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslateModule, UiState],
  templateUrl: './referral-form-page.html',
  styleUrl: './referral-flow.css',
})
export class ReferralFormPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly patientService = inject(PatientService);
  private readonly itemsService = inject(ItemsService);
  private readonly centerService = inject(ReferralCenterService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly referralService = inject(ReferralService);
  private readonly translate = inject(TranslateService);

  readonly form = this.formBuilder.nonNullable.group({
    destinationKey: ['', Validators.required],
    requestingProfessionalId: ['', Validators.required],
    reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(500)]],
    priority: ['normal' as ReferralPriority, Validators.required],
    notes: ['', Validators.maxLength(2000)],
  });

  patient: Patient | null = null;
  healthsites: Healthsite[] = [];
  centers: ReferralCenter[] = [];
  professionals: Professional[] = [];
  isLoading = true;
  isSubmitting = false;
  errorMessageKey = '';
  feedbackMessageKey = '';

  private idempotencyKey = this.createIdempotencyKey();
  readonly isEditMode = this.route.snapshot.data?.['mode'] === 'edit';
  referralId = '';

  ngOnInit(): void {
    if (this.isEditMode) {
      this.loadEdit();
      return;
    }

    const patientId = this.route.snapshot.paramMap.get('id') ?? '';
    if (!patientId) {
      this.errorMessageKey = 'REFERRAL.NO_PATIENT_ID';
      this.isLoading = false;
      return;
    }

    this.loadSetup(() => this.patientService.getPatient(patientId));
  }

  displayName(): string {
    return this.patient ? patientDisplayName(this.patient.fullName, this.patient.lastName) : '';
  }

  submit(): void {
    if (this.isSubmitting || !this.patient) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.feedbackMessageKey = 'REFERRAL.VALIDATION_SUMMARY';
      return;
    }

    const value = this.form.getRawValue();
    const destination = this.findDestination(value.destinationKey);
    if (!destination) {
      this.feedbackMessageKey = 'REFERRAL.HEALTHSITE_REQUIRED';
      return;
    }

    const payload: Omit<ReferralCreatePayload, 'patientId'> = {
      destination,
      reason: value.reason.trim(),
      priority: value.priority,
      notes: value.notes.trim() || null,
      requestingProfessionalId: value.requestingProfessionalId,
    };

    this.isSubmitting = true;
    this.feedbackMessageKey = 'REFERRAL.SAVING';
    const request$ = this.isEditMode
      ? this.referralService.patch(this.referralId, payload)
      : this.referralService.create(
          { ...payload, patientId: this.patient.id },
          this.idempotencyKey,
        );

    request$.subscribe({
      next: (referral) => {
        this.feedbackMessageKey = this.isEditMode
          ? 'REFERRAL.UPDATED_REDIRECT'
          : 'REFERRAL.CREATED_REDIRECT';
        void this.router.navigate(['/derivaciones', referral.id], {
          ...(this.isEditMode ? {} : { queryParams: { created: '1' } }),
        });
      },
      error: (error: HttpErrorResponse) => {
        this.isSubmitting = false;
        this.feedbackMessageKey = httpErrorMessageKey(error, 'referralCreate');
      },
    });
  }

  private createIdempotencyKey(): string {
    if (globalThis.crypto?.randomUUID) {
      return globalThis.crypto.randomUUID();
    }
    return `referral-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  private loadEdit(): void {
    this.referralId = this.route.snapshot.paramMap.get('id') ?? '';
    if (!this.referralId) {
      this.errorMessageKey = 'REFERRAL.NO_REFERRAL_ID';
      this.isLoading = false;
      return;
    }

    this.referralService.getById(this.referralId).subscribe({
      next: (referral) => {
        if (referral.status !== 'draft') {
          this.errorMessageKey = 'REFERRAL.NOT_DRAFT';
          this.isLoading = false;
          return;
        }

        this.loadSetup(
          () => this.patientService.getPatient(referral.patientId),
          referral.destination.source === 'internal'
            ? `internal:${referral.destination.centerId ?? referral.destination.healthsiteId}`
            : `external:${referral.destination.healthsiteId}`,
          referral.requestingProfessionalId ?? '',
          referral,
        );
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey =
          error.status === 404 ? 'REFERRAL.NOT_FOUND' : httpErrorMessageKey(error, 'referral');
        this.isLoading = false;
      },
    });
  }

  private loadSetup(
    patientRequest: () => ReturnType<PatientService['getPatient']>,
    destinationKey = '',
    requestingProfessionalId = '',
    referral?: {
      reason: string;
      priority: ReferralPriority;
      notes: string | null;
    },
  ): void {
    forkJoin({
      patient: patientRequest(),
      healthsites: this.itemsService.getHealthsites(),
      centers: this.centerService.getCenters(true),
      professionals: this.professionalService.getProfessionals({
        active: true,
        limit: 100,
      }),
    }).subscribe({
      next: ({ patient, healthsites, centers, professionals }) => {
        this.patient = patient;
        this.healthsites = healthsites;
        this.centers = centers;
        this.professionals = professionals.items;
        this.form.patchValue({
          destinationKey,
          requestingProfessionalId,
          reason: referral?.reason ?? '',
          priority: referral?.priority ?? 'normal',
          notes: referral?.notes ?? '',
        });
        this.isLoading = false;
        if (!healthsites.length && !centers.length) {
          this.errorMessageKey = 'REFERRAL.NO_HEALTHSITES';
        }
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey =
          error.status === 404 ? 'PATIENT.NOT_FOUND' : httpErrorMessageKey(error, 'referralCreate');
        this.isLoading = false;
      },
    });
  }

  private findDestination(key: string): ReferralCreatePayload['destination'] | null {
    if (key.startsWith('internal:')) {
      const center = this.centers.find((item) => item.id === key.slice('internal:'.length));
      return center
        ? {
            healthsiteId: center.id,
            centerId: center.id,
            source: 'internal',
            name: center.name,
            address: center.address,
          }
        : null;
    }

    if (key.startsWith('external:')) {
      const healthsite = this.healthsites.find((item) => item.id === key.slice('external:'.length));
      return healthsite
        ? {
            healthsiteId: healthsite.id,
            source: 'external',
            name: healthsite.name,
            address: healthsite.address,
          }
        : null;
    }

    return null;
  }
}
