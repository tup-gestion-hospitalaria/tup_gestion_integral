import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subject, combineLatest, from, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  map,
  mergeMap,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs/operators';

import {
  APPOINTMENT_TIMEZONE,
  addMinutesToIso,
  localIsoFromDateAndTime,
} from '../../core/appointment-date';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { professionalAppointmentDurationMinutes } from '../../core/professional-appointment-duration';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Appointment } from '../../models/appointment';
import { Professional } from '../../models/professional';
import { AppointmentService } from '../../services/appointment.service';
import { PatientService } from '../../services/patient.service';
import { ProfessionalService } from '../../services/professional.service';
import { AppToastService } from '../../shared/app-toast.service';
import {
  AppointmentDayMatrix,
  AppointmentMatrixPatientSummary,
  AppointmentSlotSelection,
} from '../../shared/appointment-day-matrix';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-appointment-reschedule-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslateModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    UiState,
    AppointmentDayMatrix,
  ],
  templateUrl: './appointment-reschedule-page.html',
  styleUrl: './appointment-reschedule-page.css',
})
export class AppointmentReschedulePage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly appointmentService = inject(AppointmentService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly patientService = inject(PatientService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  readonly APPOINTMENT_TIMEZONE = APPOINTMENT_TIMEZONE;

  readonly form = this.formBuilder.nonNullable.group({
    date: ['', Validators.required],
    startTime: ['', Validators.required],
  });

  appointment: Appointment | null = null;
  professional: Professional | null = null;
  appointmentsByProfessional = new Map<string, Appointment[]>();
  patientSummaries = new Map<string, AppointmentMatrixPatientSummary>();
  selectedSlot: AppointmentSlotSelection | null = null;

  isLoading = true;
  isLoadingDaySchedule = false;
  isSubmitting = false;
  errorMessageKey = '';

  private readonly destroy$ = new Subject<void>();

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.setupDayScheduleLoader();

    this.appointmentService.getById(id).subscribe({
      next: (appointment) => {
        this.appointment = appointment;
        const startTime = new Date(appointment.startsAt).toLocaleTimeString('en-GB', {
          timeZone: APPOINTMENT_TIMEZONE,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        this.form.patchValue({
          date: appointment.date,
          startTime,
        });
        this.selectedSlot = {
          dateYmd: appointment.date,
          professionalId: appointment.professionalId,
          startTime,
        };

        this.professionalService.getProfessional(appointment.professionalId).subscribe({
          next: (professional) => {
            this.professional = professional;
            this.isLoading = false;
          },
          error: (error: HttpErrorResponse) => {
            this.errorMessageKey = httpErrorMessageKey(error, 'professionals');
            this.isLoading = false;
          },
        });
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey =
          error.status === 404
            ? 'APPOINTMENTS.NOT_FOUND'
            : httpErrorMessageKey(error, 'appointments');
        this.isLoading = false;
      },
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get appointmentDurationMinutes(): number {
    return professionalAppointmentDurationMinutes(this.professional);
  }

  onSlotSelected(selection: AppointmentSlotSelection): void {
    this.selectedSlot = selection;
    this.form.patchValue({ date: selection.dateYmd, startTime: selection.startTime });
  }

  private setupDayScheduleLoader(): void {
    combineLatest([
      this.form.controls.date.valueChanges.pipe(startWith(this.form.controls.date.value)),
    ])
      .pipe(
        debounceTime(0),
        switchMap(([date]) => {
          const professionalId = this.appointment?.professionalId;
          if (!professionalId || !date) {
            this.isLoadingDaySchedule = false;
            this.appointmentsByProfessional = new Map();
            return of([] as Appointment[]);
          }

          this.isLoadingDaySchedule = true;
          return this.appointmentService
            .list({ from: date, to: date, professionalId, limit: 50, page: 1 })
            .pipe(
              map((page) => page.items),
              tap(() => {
                this.isLoadingDaySchedule = false;
              }),
              catchError(() => {
                this.isLoadingDaySchedule = false;
                return of([] as Appointment[]);
              }),
            );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe((items) => {
        const professionalId = this.appointment?.professionalId;
        if (professionalId) {
          this.appointmentsByProfessional = new Map([[professionalId, items]]);
        }
        this.loadPatientSummariesFromAppointments(items);
      });
  }

  private loadPatientSummariesFromAppointments(items: Appointment[]): void {
    const ids = new Set(items.map((item) => item.patientId));
    const next = new Map(this.patientSummaries);
    const missing = [...ids].filter((id) => !next.has(id));

    if (missing.length === 0) {
      return;
    }

    from(missing)
      .pipe(
        mergeMap(
          (id) =>
            this.patientService.getPatient(id).pipe(
              catchError(() => of(null)),
              map((patient) => ({ id, patient })),
            ),
          3,
        ),
        takeUntil(this.destroy$),
      )
      .subscribe((entry) => {
        if (!entry.patient) {
          return;
        }
        const updated = new Map(this.patientSummaries);
        updated.set(entry.id, {
          displayName: patientDisplayName(entry.patient.fullName, entry.patient.lastName),
          documentNumber: entry.patient.documentNumber,
        });
        this.patientSummaries = updated;
      });
  }

  submit(): void {
    if (!this.appointment || !this.selectedSlot || this.isSubmitting) {
      if (!this.selectedSlot && !this.isSubmitting) {
        this.toast.show(this.translate.instant('APPOINTMENTS.PICK_AVAILABLE_SLOT'), 'err');
      }
      return;
    }

    const startsAt = localIsoFromDateAndTime(
      this.selectedSlot.dateYmd,
      this.selectedSlot.startTime,
    );
    const endsAt = addMinutesToIso(startsAt, this.appointmentDurationMinutes);

    this.isSubmitting = true;
    this.appointmentService
      .patch(this.appointment.id, {
        version: this.appointment.version,
        startsAt,
        endsAt,
      })
      .subscribe({
        next: () => {
          this.toast.show(this.translate.instant('APPOINTMENTS.RESCHEDULE_SUCCESS'));
          void this.router.navigate(['/turnos', this.appointment!.id]);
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
