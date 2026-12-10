import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { HasUnsavedChanges } from '../../core/has-unsaved-changes';
import { PROFESSIONAL_APPOINTMENT_DURATION_OPTIONS } from '../../core/professional-appointment-duration';

import { wireBirthDatePickerControls } from '../../core/birth-date-picker.bridge';
import { normalizeBirthDateInput, parseBirthDateToDate } from '../../core/birth-date.util';
import {
  birthDateValidator,
  cuilValidator,
  documentNumberValidator,
  normalizeCuilDigits,
  professionalFieldError,
  ProfessionalFieldError,
} from '../../core/professional-identity.validators';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { Institution } from '../../models/institution';
import {
  DOCUMENT_TYPES,
  LICENSE_JURISDICTIONS,
  PROFESSIONAL_PROFESSIONS,
  PROFESSIONAL_SEX_OPTIONS,
  Professional,
  ProfessionalIdentityMatch,
  ProfessionalProfession,
} from '../../models/professional';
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
import { UnsavedChangesDialogService } from '../../shared/unsaved-changes-dialog.service';
import { validateProfessionalSchedule } from './professional-schedule.validators';

type FormMode = 'create' | 'edit';

const TOTAL_STEPS = 5;

const STEP_FIELDS: Record<number, string[]> = {
  1: ['documentType', 'documentNumber', 'cuil'],
  2: ['firstName', 'lastName', 'birthDate', 'sex'],
  3: ['landline', 'phone', 'email', 'userId'],
  4: ['licenseNumber', 'licenseJurisdiction', 'profession', 'specialtyIds'],
  5: ['appointmentDurationMinutes'],
};

@Component({
  selector: 'app-professional-form-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatSelectModule,
    MatButtonModule,
    MatCheckboxModule,
    MatProgressBarModule,
    MatTooltipModule,
    TranslateModule,
    ScheduleEditor,
    UiState,
  ],
  templateUrl: './professional-form-page.html',
  styleUrl: './professional-form-page.css',
})
export class ProfessionalFormPage implements OnInit, HasUnsavedChanges {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly professionalService = inject(ProfessionalService);
  private readonly specialtyService = inject(SpecialtyService);
  private readonly institutionService = inject(InstitutionService);
  private readonly userService = inject(UserService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(AppToastService);
  private readonly unsavedChangesDialog = inject(UnsavedChangesDialogService);

  readonly totalSteps = TOTAL_STEPS;
  readonly appointmentDurationOptions = PROFESSIONAL_APPOINTMENT_DURATION_OPTIONS;
  readonly documentTypes = DOCUMENT_TYPES;
  readonly sexOptions = PROFESSIONAL_SEX_OPTIONS;
  readonly professions = PROFESSIONAL_PROFESSIONS;
  readonly jurisdictions = LICENSE_JURISDICTIONS;

  mode: FormMode = 'create';
  professionalId = '';
  currentStep = 1;
  specialties: Specialty[] = [];
  linkableUsers: UserProfile[] = [];
  institution: Institution | null = null;
  availability: ScheduleSlot[] = [];

  identityVerified = false;
  identityChecking = false;
  identityDuplicate: ProfessionalIdentityMatch | null = null;
  identityErrorKey = '';
  wizardAlertKey = '';
  wizardAlertParams: Record<string, string | number> = {};

  form: FormGroup = this.buildForm();
  isLoading = false;
  isSaving = false;
  loadErrorKey = '';
  stepFieldsShowErrors = false;
  private originalSnapshot = '';

  readonly birthDatePickerControl = new FormControl<Date | null>(null);
  readonly maxBirthDate = new Date();
  onBirthDateInputBlur = (): void => undefined;

  birthDatePickerStartAt(): Date {
    const parsed = parseBirthDateToDate(String(this.form.get('birthDate')?.value ?? ''));
    return parsed ?? new Date(1990, 0, 1);
  }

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

    this.restrictToDigits(this.form.get('documentNumber'), 11);
    this.restrictToDigits(this.form.get('cuil'), 11);

    const birthDateControl = this.form.get('birthDate');
    if (birthDateControl) {
      ({ onBirthDateInputBlur: this.onBirthDateInputBlur } = wireBirthDatePickerControls(
        birthDateControl,
        this.birthDatePickerControl,
        this.destroyRef,
      ));
    }

    this.form.get('documentType')?.valueChanges.subscribe(() => this.resetIdentityCheck());
    this.form.get('documentNumber')?.valueChanges.subscribe(() => this.resetIdentityCheck());
    this.form.get('cuil')?.valueChanges.subscribe(() => this.resetIdentityCheck());

    this.form.valueChanges.subscribe(() => {
      this.wizardAlertKey = '';
      this.wizardAlertParams = {};
    });

    if (this.mode === 'edit') {
      this.loadProfessional();
      return;
    }

    this.captureSnapshot();
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  canDeactivate(): boolean | Observable<boolean> {
    if (!this.hasUnsavedChanges()) {
      return true;
    }

    return this.unsavedChangesDialog.open().pipe(
      switchMap((choice) => {
        if (choice === 'cancel') {
          return of(false);
        }
        if (choice === 'discard') {
          return of(true);
        }
        return this.persistChanges().pipe(
          map((professional) => {
            if (!professional) {
              return false;
            }
            this.captureSnapshot();
            this.toast.show(this.translate.instant('PROFESSIONALS.SAVE_SUCCESS'), 'ok');
            return true;
          }),
        );
      }),
    );
  }

  hasUnsavedChanges(): boolean {
    if (this.isLoading) {
      return false;
    }
    return this.currentSnapshot() !== this.originalSnapshot;
  }

  progressValue(): number {
    return (this.currentStep / this.totalSteps) * 100;
  }

  stepTitleKey(): string {
    return this.stepTitleKeyFor(this.currentStep);
  }

  stepTitleKeyFor(step: number): string {
    return `PROFESSIONALS.WIZARD_STEP_${step}_TITLE`;
  }

  stepTitleFor(step: number): string {
    return this.translate.instant(this.stepTitleKeyFor(step));
  }

  professionLabel(profession: ProfessionalProfession): string {
    return this.translate.instant(`PROFESSIONALS.PROFESSION_${profession.toUpperCase()}`);
  }

  specialtyNames(ids: string[]): string {
    const labels = ids
      .map((id) => this.specialties.find((item) => item.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    return labels.length ? labels.join(', ') : '—';
  }

  private restrictToDigits(control: AbstractControl | null, maxLength: number): void {
    if (!control) {
      return;
    }

    control.valueChanges.subscribe((value) => {
      const digits = String(value ?? '')
        .replace(/\D/g, '')
        .slice(0, maxLength);
      if (digits !== String(value ?? '')) {
        control.setValue(digits, { emitEvent: true });
      }
    });
  }

  private buildForm(): FormGroup {
    return this.fb.group({
      documentType: ['DNI', Validators.required],
      documentNumber: ['', [Validators.required, documentNumberValidator()]],
      cuil: ['', [Validators.required, cuilValidator()]],
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      birthDate: ['', [Validators.required, birthDateValidator()]],
      sex: ['', Validators.required],
      landline: [''],
      phone: [''],
      email: ['', [Validators.required, Validators.email]],
      userId: [null as string | null],
      licenseNumber: ['', [Validators.required, Validators.minLength(2)]],
      licenseJurisdiction: ['', Validators.required],
      profession: ['', Validators.required],
      specialtyIds: [[] as string[]],
      active: [true],
      appointmentDurationMinutes: [30, Validators.required],
      acceptsOverbookings: [false],
    });
  }

  private loadProfessional(): void {
    this.isLoading = true;
    this.professionalService.getProfessional(this.professionalId).subscribe({
      next: (professional: Professional) => {
        this.form.patchValue({
          firstName: professional.firstName,
          lastName: professional.lastName,
          documentType: professional.documentType || 'DNI',
          documentNumber: professional.documentNumber,
          cuil: professional.cuil,
          birthDate: professional.birthDate,
          sex: professional.sex,
          licenseNumber: professional.licenseNumber,
          licenseJurisdiction: professional.licenseJurisdiction,
          profession: professional.profession,
          email: professional.email,
          phone: professional.phone,
          landline: professional.landline,
          specialtyIds: professional.specialtyIds,
          userId: professional.userId,
          active: professional.active,
          appointmentDurationMinutes: professional.appointmentDurationMinutes,
          acceptsOverbookings: professional.acceptsOverbookings === true,
        });
        this.availability = professional.availability.map((slot) => ({ ...slot }));
        this.form.updateValueAndValidity();
        this.identityVerified = this.isStepValid(1);
        this.captureSnapshot();
        this.isLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.loadErrorKey = httpErrorMessageKey(error, 'professionals');
        this.isLoading = false;
      },
    });
  }

  resetIdentityCheck(): void {
    this.identityVerified = false;
    this.identityDuplicate = null;
    this.identityErrorKey = '';
  }

  verifyIdentity(): void {
    this.touchStepFields(1);
    if (!this.isStepValid(1)) {
      this.stepFieldsShowErrors = true;
      return;
    }
    this.stepFieldsShowErrors = false;

    this.identityChecking = true;
    this.identityErrorKey = '';
    this.identityDuplicate = null;

    const { documentType, documentNumber, cuil } = this.form.getRawValue();
    this.professionalService
      .checkIdentity({
        documentType,
        documentNumber: String(documentNumber).replace(/\D/g, ''),
        cuil: normalizeCuilDigits(cuil),
        excludeId: this.mode === 'edit' ? this.professionalId : undefined,
      })
      .subscribe({
        next: (result) => {
          this.identityChecking = false;
          if (result.duplicate && result.match) {
            this.identityDuplicate = result.match;
            this.identityVerified = false;
            return;
          }
          this.identityVerified = true;
          this.identityErrorKey = '';
          this.wizardAlertKey = '';
          this.wizardAlertParams = {};
        },
        error: (error: HttpErrorResponse) => {
          this.identityChecking = false;
          this.identityErrorKey = httpErrorMessageKey(error, 'professionals');
        },
      });
  }

  showFieldError(field: string): boolean {
    const control = this.form.get(field);
    if (!control) {
      return false;
    }
    const onCurrentStep = (STEP_FIELDS[this.currentStep] ?? []).includes(field);
    if (!onCurrentStep) {
      return false;
    }
    return (control.touched || this.stepFieldsShowErrors) && control.invalid;
  }

  fieldError(field: string): ProfessionalFieldError | null {
    if (!this.showFieldError(field)) {
      return null;
    }
    const control = this.form.get(field);
    return professionalFieldError(field, control?.errors ?? null);
  }

  private touchStepFields(step: number): void {
    for (const field of STEP_FIELDS[step] ?? []) {
      this.form.get(field)?.markAsTouched();
    }
  }

  private isStepValid(step: number): boolean {
    const fields = STEP_FIELDS[step] ?? [];
    if (fields.length === 0) {
      return true;
    }
    return fields.every((field) => this.form.get(field)?.valid);
  }

  private isStepComplete(step: number): boolean {
    if (!this.isStepValid(step)) {
      return false;
    }
    if (step === 1 && !this.identityVerified) {
      return false;
    }
    return true;
  }

  private firstIncompleteStep(): number {
    for (let step = 1; step <= this.totalSteps; step += 1) {
      if (!this.isStepComplete(step)) {
        return step;
      }
    }
    return 0;
  }

  private touchAllWizardFields(): void {
    for (let step = 1; step <= this.totalSteps; step += 1) {
      this.touchStepFields(step);
    }
  }

  private showWizardAlert(key: string, params: Record<string, string | number> = {}): void {
    this.wizardAlertKey = key;
    this.wizardAlertParams = params;
  }

  private focusIncompleteStep(step: number, options: { toastOnSave?: boolean } = {}): void {
    this.currentStep = step;
    this.stepFieldsShowErrors = true;
    this.scrollWizardIntoView();

    if (step === 1 && this.isStepValid(1) && !this.identityVerified) {
      this.identityErrorKey = 'PROFESSIONALS.WIZARD_VERIFY_REQUIRED';
      this.showWizardAlert('PROFESSIONALS.WIZARD_VERIFY_REQUIRED');
      if (options.toastOnSave) {
        this.toast.show(
          this.translate.instant('PROFESSIONALS.WIZARD_SAVE_BLOCKED_IDENTITY'),
          'err',
        );
      }
      return;
    }

    this.identityErrorKey = '';
    const stepTitle = this.stepTitleFor(step);
    this.showWizardAlert('PROFESSIONALS.WIZARD_STEP_FIELDS_INVALID', {
      step,
      total: this.totalSteps,
      stepTitle,
    });

    if (options.toastOnSave) {
      this.toast.show(
        this.translate.instant('PROFESSIONALS.WIZARD_SAVE_BLOCKED', {
          step,
          total: this.totalSteps,
          stepTitle,
        }),
        'err',
      );
    }
  }

  private scrollWizardIntoView(): void {
    queueMicrotask(() => {
      const panel = document.querySelector('.wizard-panel');
      panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  nextStep(): void {
    this.touchStepFields(this.currentStep);

    if (!this.isStepComplete(this.currentStep)) {
      this.focusIncompleteStep(this.currentStep);
      return;
    }

    this.stepFieldsShowErrors = false;
    this.identityErrorKey = '';
    this.wizardAlertKey = '';
    this.wizardAlertParams = {};

    if (this.currentStep < this.totalSteps) {
      this.currentStep += 1;
    }
  }

  previousStep(): void {
    if (this.currentStep > 1) {
      this.stepFieldsShowErrors = false;
      this.wizardAlertKey = '';
      this.wizardAlertParams = {};
      this.currentStep -= 1;
    }
  }

  get availabilityErrorKey(): string {
    const error = validateProfessionalSchedule(
      this.availability,
      this.institution?.openingHours ?? [],
    );
    return error ? `PROFESSIONALS.SCHEDULE_${error.toUpperCase()}` : '';
  }

  save(): void {
    if (this.isSaving) {
      return;
    }

    this.touchAllWizardFields();
    this.form.markAllAsTouched();

    const incompleteStep = this.firstIncompleteStep();
    if (incompleteStep > 0) {
      this.focusIncompleteStep(incompleteStep, { toastOnSave: true });
      return;
    }

    if (!this.hasUnsavedChanges()) {
      this.toast.show(this.translate.instant('COMMON.UNSAVED_CHANGES_NONE'), 'ok');
      return;
    }

    if (this.availabilityErrorKey) {
      this.currentStep = 5;
      return;
    }

    this.isSaving = true;
    this.persistChanges().subscribe({
      next: (professional) => {
        this.isSaving = false;
        if (!professional) {
          return;
        }
        this.captureSnapshot();
        this.toast.show(this.translate.instant('PROFESSIONALS.SAVE_SUCCESS'), 'ok');
        this.router.navigate(['/profesionales', professional.id]);
      },
      error: () => {
        this.isSaving = false;
      },
    });
  }

  private persistChanges(): Observable<Professional | null> {
    const raw = this.form.getRawValue();
    const payload = {
      ...raw,
      documentNumber: String(raw.documentNumber).replace(/\D/g, ''),
      cuil: normalizeCuilDigits(raw.cuil),
      birthDate: normalizeBirthDateInput(String(raw.birthDate ?? '')),
      availability: this.availability,
    };

    const request$ =
      this.mode === 'create'
        ? this.professionalService.createProfessional(payload)
        : this.professionalService.replaceProfessional(this.professionalId, payload);

    return request$.pipe(
      catchError((error: HttpErrorResponse) => {
        this.toast.show(this.translate.instant(httpErrorMessageKey(error, 'professionals')), 'err');
        return of(null);
      }),
    );
  }

  private captureSnapshot(): void {
    this.originalSnapshot = this.currentSnapshot();
  }

  private currentSnapshot(): string {
    return JSON.stringify({
      form: this.form.getRawValue(),
      availability: this.availability,
    });
  }
}
