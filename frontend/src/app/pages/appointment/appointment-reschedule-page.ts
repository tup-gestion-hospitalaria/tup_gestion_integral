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
  map,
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
import { dayScheduleFromContext } from '../../core/appointment-availability';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { professionalAppointmentDurationMinutes } from '../../core/professional-appointment-duration';
import { Appointment } from '../../models/appointment';
import { Professional } from '../../models/professional';
import { AppointmentService } from '../../services/appointment.service';
import { ProfessionalService } from '../../services/professional.service';
import { AppToastService } from '../../shared/app-toast.service';
import { AppointmentDayChart } from '../../shared/appointment-day-chart';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-appointment-reschedule-page',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TranslateModule,
    UiState,
    AppointmentDayChart,
  ],
  templateUrl: './appointment-reschedule-page.html',
  styleUrl: './appointment-flow.css',
})
export class AppointmentReschedulePage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly appointmentService = inject(AppointmentService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  readonly APPOINTMENT_TIMEZONE = APPOINTMENT_TIMEZONE;

  readonly form = this.formBuilder.nonNullable.group({
    date: ['', Validators.required],
    startTime: ['', Validators.required],
  });

  appointment: Appointment | null = null;
  professional: Professional | null = null;
  dayAppointments: Appointment[] = [];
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
        this.form.patchValue({
          date: appointment.date,
          startTime: new Date(appointment.startsAt).toLocaleTimeString('en-GB', {
            timeZone: APPOINTMENT_TIMEZONE,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          }),
        });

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

  get hasValidBookableStart(): boolean {
    const schedule = this.currentDaySchedule();
    const startTime = this.form.controls.startTime.value;
    return Boolean(startTime && schedule.bookableTimes.includes(startTime));
  }

  onBookableStartSelected(startTime: string): void {
    this.form.patchValue({ startTime });
  }

  private currentDaySchedule() {
    return dayScheduleFromContext({
      availability: this.professional?.availability ?? [],
      appointments: this.dayAppointments,
      dateYmd: this.form.controls.date.value,
      durationMinutes: this.appointmentDurationMinutes,
      excludeAppointmentId: this.appointment?.id,
    });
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
            this.dayAppointments = [];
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

  private reconcileSelectedStartTime(): void {
    const schedule = this.currentDaySchedule();
    const current = this.form.controls.startTime.value;
    if (current && schedule.bookableTimes.includes(current)) {
      return;
    }
    this.form.patchValue({ startTime: schedule.bookableTimes[0] ?? '' });
  }

  submit(): void {
    if (
      !this.appointment ||
      this.form.invalid ||
      this.isSubmitting ||
      !this.hasValidBookableStart
    ) {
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
