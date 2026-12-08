import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subject, combineLatest, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs/operators';

import { addMinutesToIso, formatYmd, localIsoFromDateAndTime } from '../../core/appointment-date';
import { dayScheduleFromContext } from '../../core/appointment-availability';
import { professionalAppointmentDurationMinutes } from '../../core/professional-appointment-duration';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Appointment } from '../../models/appointment';
import { Patient } from '../../models/patient';
import { Professional } from '../../models/professional';
import { AppointmentService } from '../../services/appointment.service';
import { PatientService } from '../../services/patient.service';
import { ProfessionalService } from '../../services/professional.service';
import { AppToastService } from '../../shared/app-toast.service';
import { AppointmentDayChart } from '../../shared/appointment-day-chart';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-appointment-form-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslateModule,
    UiState,
    AppointmentDayChart,
  ],
  templateUrl: './appointment-form-page.html',
  styleUrl: './appointment-flow.css',
})
export class AppointmentFormPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly patientService = inject(PatientService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly appointmentService = inject(AppointmentService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  readonly form = this.formBuilder.nonNullable.group({
    patientId: ['', Validators.required],
    professionalId: ['', Validators.required],
    date: [formatYmd(new Date()), Validators.required],
    startTime: ['', Validators.required],
    reason: [''],
    notes: ['', Validators.maxLength(2000)],
  });

  readonly patientSuggestionLimit = 5;
  readonly minPatientQueryLength = 1;

  patient: Patient | null = null;
  patientSuggestions: Patient[] = [];
  patientSearch = '';
  selectedPatient: Patient | null = null;
  showPatientSuggestions = false;
  isSearchingPatients = false;
  professionals: Professional[] = [];
  dayAppointments: Appointment[] = [];
  isLoading = true;
  isLoadingDaySchedule = false;
  isSubmitting = false;
  errorMessageKey = '';

  private readonly destroy$ = new Subject<void>();
  private readonly patientQuery$ = new Subject<string>();

  ngOnInit(): void {
    const patientId = this.route.snapshot.queryParamMap.get('patientId') ?? '';
    const professionalId = this.route.snapshot.queryParamMap.get('professionalId') ?? '';

    if (patientId) {
      this.form.patchValue({ patientId });
      this.patientService.getPatient(patientId).subscribe({
        next: (patient) => (this.patient = patient),
        error: () => (this.patient = null),
      });
    }

    this.setupPatientLookup();
    this.setupDayScheduleLoader();
    this.setupProfessionalChangeHandler();

    this.professionalService.getProfessionals({ active: true, limit: 50, page: 1 }).subscribe({
      next: (page) => {
        this.professionals = page.items;
        if (professionalId) {
          this.form.patchValue({ professionalId });
        } else if (page.items[0]) {
          this.form.patchValue({ professionalId: page.items[0].id });
        }
        this.isLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey = httpErrorMessageKey(error, 'appointments');
        this.isLoading = false;
      },
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  patientName(): string {
    return this.patient ? patientDisplayName(this.patient.fullName, this.patient.lastName) : '';
  }

  patientOptionLabel(patient: Patient): string {
    const name = patientDisplayName(patient.fullName, patient.lastName);
    const documentNumber = patient.documentNumber?.trim();
    return documentNumber ? `${name} · DNI ${documentNumber}` : name;
  }

  onPatientDniInput(event: Event): void {
    const nextValue = (event.target as HTMLInputElement).value;
    this.patientSearch = nextValue;
    this.clearSelectedPatient();
    this.patientQuery$.next(nextValue);
  }

  onPatientLookupFocus(): void {
    if (this.patientSearch.trim().length >= this.minPatientQueryLength) {
      this.showPatientSuggestions = true;
    }
  }

  onPatientLookupBlur(): void {
    setTimeout(() => {
      this.showPatientSuggestions = false;
    }, 150);
  }

  selectPatient(patient: Patient): void {
    this.selectedPatient = patient;
    this.patientSearch = patient.documentNumber?.trim() ?? '';
    this.form.patchValue({ patientId: patient.id });
    this.patientSuggestions = [];
    this.showPatientSuggestions = false;
  }

  private setupPatientLookup(): void {
    this.patientQuery$
      .pipe(
        debounceTime(80),
        distinctUntilChanged(),
        tap((query) => {
          const trimmed = query.trim();
          if (trimmed.length < this.minPatientQueryLength) {
            this.patientSuggestions = [];
            this.isSearchingPatients = false;
            this.showPatientSuggestions = false;
          }
        }),
        switchMap((query) => {
          const trimmed = query.trim();
          if (trimmed.length < this.minPatientQueryLength) {
            return of(null);
          }

          this.isSearchingPatients = true;
          this.showPatientSuggestions = true;
          return this.patientService.getPatients({
            active: true,
            limit: this.patientSuggestionLimit,
            page: 1,
            sort: 'fullName',
            order: 'asc',
            q: trimmed,
          });
        }),
        takeUntil(this.destroy$),
      )
      .subscribe({
        next: (page) => {
          if (!page) {
            return;
          }

          this.patientSuggestions = page.items.slice(0, this.patientSuggestionLimit);
          this.isSearchingPatients = false;
        },
        error: () => {
          this.patientSuggestions = [];
          this.isSearchingPatients = false;
        },
      });
  }

  private clearSelectedPatient(): void {
    this.selectedPatient = null;
    this.form.patchValue({ patientId: '' });
  }

  get selectedProfessional(): Professional | undefined {
    return this.professionals.find((item) => item.id === this.form.controls.professionalId.value);
  }

  get appointmentDurationMinutes(): number {
    return professionalAppointmentDurationMinutes(this.selectedProfessional);
  }

  get hasValidBookableStart(): boolean {
    const schedule = this.currentDaySchedule();
    const startTime = this.form.controls.startTime.value;
    return Boolean(startTime && schedule.bookableTimes.includes(startTime));
  }

  onBookableStartSelected(startTime: string): void {
    this.form.patchValue({ startTime });
  }

  private currentDaySchedule() {
    const professional = this.selectedProfessional;
    return dayScheduleFromContext({
      availability: professional?.availability ?? [],
      appointments: this.dayAppointments,
      dateYmd: this.form.controls.date.value,
      durationMinutes: this.appointmentDurationMinutes,
    });
  }

  private setupProfessionalChangeHandler(): void {
    this.form.controls.professionalId.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.form.patchValue({ startTime: '' });
    });

    this.form.controls.date.valueChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.reconcileSelectedStartTime();
    });
  }

  private reconcileSelectedStartTime(): void {
    const schedule = this.currentDaySchedule();
    const current = this.form.controls.startTime.value;
    if (current && schedule.bookableTimes.includes(current)) {
      return;
    }
    this.form.patchValue({ startTime: schedule.bookableTimes[0] ?? '' });
  }

  private setupDayScheduleLoader(): void {
    combineLatest([
      this.form.controls.professionalId.valueChanges.pipe(
        startWith(this.form.controls.professionalId.value),
      ),
      this.form.controls.date.valueChanges.pipe(startWith(this.form.controls.date.value)),
    ])
      .pipe(
        debounceTime(0),
        switchMap(([professionalId, date]) => {
          if (!professionalId || !date) {
            this.isLoadingDaySchedule = false;
            this.dayAppointments = [];
            return of([] as Appointment[]);
          }

          this.isLoadingDaySchedule = true;
          return this.appointmentService
            .list({
              from: date,
              to: date,
              professionalId,
              limit: 50,
              page: 1,
            })
            .pipe(
              map((page) => page.items),
              tap(() => {
                this.isLoadingDaySchedule = false;
              }),
              catchError(() => {
                this.isLoadingDaySchedule = false;
                this.dayAppointments = [];
                return of([] as Appointment[]);
              }),
            );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe((items) => {
        this.dayAppointments = items;
        this.reconcileSelectedStartTime();
      });
  }

  submit(): void {
    if (this.form.invalid || this.isSubmitting || !this.hasValidBookableStart) {
      if (!this.hasValidBookableStart && !this.isSubmitting) {
        this.toast.show(this.translate.instant('APPOINTMENTS.PICK_AVAILABLE_SLOT'), 'err');
      }
      return;
    }

    const value = this.form.getRawValue();
    const startsAt = localIsoFromDateAndTime(value.date, value.startTime);
    const endsAt = addMinutesToIso(startsAt, this.appointmentDurationMinutes);

    this.isSubmitting = true;
    this.appointmentService
      .create({
        patientId: value.patientId,
        professionalId: value.professionalId,
        startsAt,
        endsAt,
        reason: value.reason || null,
        notes: value.notes || null,
      })
      .subscribe({
        next: (appointment) => {
          this.toast.show(this.translate.instant('APPOINTMENTS.CREATED_SUCCESS'));
          void this.router.navigate(['/turnos', appointment.id]);
        },
        error: (error: HttpErrorResponse) => {
          this.isSubmitting = false;
          this.toast.show(
            this.translate.instant(httpErrorMessageKey(error, 'appointmentsCreate')),
            'err',
          );
        },
      });
  }
}
