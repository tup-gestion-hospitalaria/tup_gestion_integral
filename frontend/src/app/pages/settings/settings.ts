import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import {
  DAYS_OF_WEEK,
  DayOfWeek,
  InstitutionSchedule,
  InstitutionSettings,
  TimeSlot,
} from '../../models/institution-settings';
import { AuthService } from '../../services/auth.service';
import { InstitutionSettingsService } from '../../services/institution-settings.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { UiState } from '../../shared/ui-state';
import { dayScheduleValidator, timeSlotValidator } from './institution-schedule.validators';

type TimeSlotFormGroup = FormGroup<{
  open: FormControl<string>;
  close: FormControl<string>;
}>;

type DayScheduleFormGroup = FormGroup<{
  enabled: FormControl<boolean>;
  slots: FormArray<TimeSlotFormGroup>;
}>;

const MAX_SLOTS_PER_DAY = 6;

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    RouterLink,
    TranslateModule,
    UiState,
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings implements OnInit {
  readonly version = '1.0.0';
  readonly userAgent = navigator.userAgent;
  readonly daysOfWeek = DAYS_OF_WEEK;
  readonly maxSlotsPerDay = MAX_SLOTS_PER_DAY;

  readonly authService = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly institutionService = inject(InstitutionSettingsService);
  private readonly toast = inject(AppToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);

  isLoadingInstitution = false;
  institutionLoadError = false;
  isSavingInstitution = false;
  institutionSaveError = '';

  readonly institutionForm = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    address: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(200)]],
    phone: ['', [Validators.required, Validators.pattern(/^[+\d\s().-]{5,30}$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    schedule: this.formBuilder.nonNullable.group(
      DAYS_OF_WEEK.reduce(
        (acc, day) => {
          acc[day] = this.createDayGroup();
          return acc;
        },
        {} as Record<DayOfWeek, DayScheduleFormGroup>,
      ),
    ),
  });

  ngOnInit(): void {
    if (this.canManageInstitution) {
      this.loadInstitutionSettings();
    }
  }

  get canManageInstitution(): boolean {
    return this.authService.isAdmin() && this.authService.isApproved();
  }

  get accountStatusLabel(): string {
    const status = this.authService.accountProfile?.status ?? 'pending';

    switch (status) {
      case 'approved':
        return this.translate.instant('SETTINGS.STATUS_APPROVED');
      case 'rejected':
        return this.translate.instant('SETTINGS.STATUS_REJECTED');
      case 'disabled':
        return this.translate.instant('SETTINGS.STATUS_DISABLED');
      case 'pending':
      default:
        return this.translate.instant('SETTINGS.STATUS_PENDING');
    }
  }

  get accountRoleLabel(): string {
    switch (this.authService.accountProfile?.role) {
      case 'admin':
        return this.translate.instant('SETTINGS.ROLE_ADMIN');
      case 'user':
        return this.translate.instant('SETTINGS.ROLE_USER');
      default:
        return this.translate.instant('SETTINGS.ROLE_UNASSIGNED');
    }
  }

  get statusNotice(): { textKey: string; type: 'info' | 'warning' | 'error' } | null {
    const status = this.authService.accountProfile?.status;

    if (!status || status === 'approved') {
      return null;
    }

    switch (status) {
      case 'pending':
        return { textKey: 'SETTINGS.NOTICE_PENDING', type: 'warning' };
      case 'rejected':
        return { textKey: 'SETTINGS.NOTICE_REJECTED', type: 'error' };
      case 'disabled':
        return { textKey: 'SETTINGS.NOTICE_DISABLED', type: 'error' };
      default:
        return null;
    }
  }

  dayGroup(day: DayOfWeek): DayScheduleFormGroup {
    return this.institutionForm.controls.schedule.controls[day];
  }

  daySlots(day: DayOfWeek): FormArray<TimeSlotFormGroup> {
    return this.dayGroup(day).controls.slots;
  }

  onDayToggle(day: DayOfWeek, enabled: boolean): void {
    const group = this.dayGroup(day);
    const slots = group.controls.slots;
    if (enabled && slots.length === 0) {
      slots.push(this.createSlotGroup({ open: '08:00', close: '17:00' }));
    }
    group.updateValueAndValidity();
  }

  addSlot(day: DayOfWeek): void {
    const slots = this.daySlots(day);
    if (slots.length >= MAX_SLOTS_PER_DAY) {
      return;
    }
    slots.push(this.createSlotGroup({ open: '08:00', close: '12:00' }));
    this.dayGroup(day).updateValueAndValidity();
  }

  removeSlot(day: DayOfWeek, index: number): void {
    const slots = this.daySlots(day);
    slots.removeAt(index);
    this.dayGroup(day).updateValueAndValidity();
  }

  retryLoadInstitution(): void {
    this.loadInstitutionSettings();
  }

  saveInstitutionSettings(): void {
    this.institutionSaveError = '';
    if (this.institutionForm.invalid || this.isSavingInstitution) {
      this.institutionForm.markAllAsTouched();
      return;
    }

    const raw = this.institutionForm.getRawValue();
    const schedule = DAYS_OF_WEEK.reduce((acc, day) => {
      const dayVal = raw.schedule[day];
      acc[day] = {
        enabled: dayVal.enabled,
        slots: dayVal.enabled
          ? dayVal.slots.map((slot) => ({
              open: slot.open.trim(),
              close: slot.close.trim(),
            }))
          : [],
      };
      return acc;
    }, {} as InstitutionSchedule);

    this.isSavingInstitution = true;
    this.institutionService
      .updateInstitutionSettings({
        name: raw.name.trim(),
        address: raw.address.trim(),
        phone: raw.phone.trim(),
        email: raw.email.trim().toLowerCase(),
        schedule,
      })
      .subscribe({
        next: (saved) => {
          this.applyInstitutionSettings(saved);
          this.isSavingInstitution = false;
          this.toast.show(this.translate.instant('SETTINGS.INSTITUTION.SAVE_SUCCESS'));
        },
        error: () => {
          this.isSavingInstitution = false;
          this.institutionSaveError = 'SETTINGS.INSTITUTION.SAVE_ERROR';
          this.toast.show(this.translate.instant(this.institutionSaveError), 'err');
        },
      });
  }

  logout(): void {
    this.confirmDialog.confirmLogout().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      void this.authService.logout();
    });
  }

  private loadInstitutionSettings(): void {
    this.isLoadingInstitution = true;
    this.institutionLoadError = false;
    this.institutionService.getInstitutionSettings().subscribe({
      next: (settings) => {
        this.applyInstitutionSettings(settings);
        this.isLoadingInstitution = false;
      },
      error: () => {
        this.institutionLoadError = true;
        this.isLoadingInstitution = false;
      },
    });
  }

  private applyInstitutionSettings(settings: InstitutionSettings): void {
    this.institutionForm.patchValue({
      name: settings.name ?? '',
      address: settings.address ?? '',
      phone: settings.phone ?? '',
      email: settings.email ?? '',
    });

    for (const day of DAYS_OF_WEEK) {
      const dayConfig = settings.schedule?.[day] ?? { enabled: false, slots: [] };
      const group = this.dayGroup(day);
      group.controls.enabled.setValue(Boolean(dayConfig.enabled));
      const slotsArray = group.controls.slots;
      slotsArray.clear();
      for (const slot of dayConfig.slots ?? []) {
        slotsArray.push(this.createSlotGroup(slot));
      }
      group.updateValueAndValidity();
    }
  }

  private createDayGroup(): DayScheduleFormGroup {
    return this.formBuilder.nonNullable.group(
      {
        enabled: [false],
        slots: this.formBuilder.array<TimeSlotFormGroup>([]),
      },
      { validators: [dayScheduleValidator] },
    );
  }

  private createSlotGroup(slot: TimeSlot): TimeSlotFormGroup {
    return this.formBuilder.nonNullable.group(
      {
        open: [slot.open, [Validators.required]],
        close: [slot.close, [Validators.required]],
      },
      { validators: [timeSlotValidator] },
    );
  }
}
