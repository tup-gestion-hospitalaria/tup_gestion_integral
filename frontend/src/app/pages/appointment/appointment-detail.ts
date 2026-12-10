import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { APPOINTMENT_TIMEZONE } from '../../core/appointment-date';
import { titledFullName } from '../../core/professional-display';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Appointment, AppointmentStatus } from '../../models/appointment';
import { Patient } from '../../models/patient';
import { Professional } from '../../models/professional';
import { AppointmentService } from '../../services/appointment.service';
import { PatientService } from '../../services/patient.service';
import { ProfessionalService } from '../../services/professional.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { UiState } from '../../shared/ui-state';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-appointment-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslateModule, MatButtonModule, UiState],
  templateUrl: './appointment-detail.html',
  styleUrl: './appointment-detail.css',
})
export class AppointmentDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly appointmentService = inject(AppointmentService);
  private readonly patientService = inject(PatientService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);
  private readonly authService = inject(AuthService);

  readonly APPOINTMENT_TIMEZONE = APPOINTMENT_TIMEZONE;

  appointment: Appointment | null = null;
  patient: Patient | null = null;
  professional: Professional | null = null;
  isLoading = true;
  isTransitioning = false;
  errorMessageKey = '';

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.appointmentService.getById(id).subscribe({
      next: (appointment) => {
        this.appointment = appointment;
        forkJoin({
          patient: this.patientService
            .getPatient(appointment.patientId)
            .pipe(catchError(() => of(null))),
          professional: this.professionalService
            .getProfessional(appointment.professionalId)
            .pipe(catchError(() => of(null))),
        }).subscribe(({ patient, professional }) => {
          this.patient = patient;
          this.professional = professional;
          this.isLoading = false;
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

  patientLabel(): string {
    if (!this.patient) {
      return '—';
    }
    return `${patientDisplayName(this.patient.fullName, this.patient.lastName)} (${this.patient.documentNumber})`;
  }

  professionalLabel(): string {
    return this.professional ? titledFullName(this.professional) : '—';
  }

  get canReschedule(): boolean {
    return (
      this.authService.canManageAppointments() &&
      !!this.appointment &&
      ['pending', 'confirmed'].includes(this.appointment.status)
    );
  }

  get allowedTransitions(): AppointmentStatus[] {
    if (!this.appointment) {
      return [];
    }

    const role =
      this.authService.accountProfile?.role === 'user'
        ? 'professional'
        : this.authService.accountProfile?.role;
    const ownAppointment = this.professional?.userId === this.authService.user?.uid;
    const map: Partial<Record<AppointmentStatus, AppointmentStatus[]>> =
      role === 'admin'
        ? { pending: ['confirmed', 'cancelled'], confirmed: ['attended', 'absent', 'cancelled'] }
        : role === 'administrative'
          ? { pending: ['confirmed', 'cancelled'], confirmed: ['cancelled'] }
          : ownAppointment
            ? { confirmed: ['attended', 'absent'] }
            : {};
    return map[this.appointment.status] ?? [];
  }

  statusLabel(status: AppointmentStatus): string {
    const keys: Record<AppointmentStatus, string> = {
      pending: 'APPOINTMENTS.STATUS_PENDING',
      confirmed: 'APPOINTMENTS.STATUS_CONFIRMED',
      attended: 'APPOINTMENTS.STATUS_ATTENDED',
      cancelled: 'APPOINTMENTS.STATUS_CANCELLED',
      absent: 'APPOINTMENTS.STATUS_ABSENT',
    };
    return this.translate.instant(keys[status]);
  }

  transitionLabel(status: AppointmentStatus): string {
    const keys: Record<AppointmentStatus, string> = {
      pending: 'APPOINTMENTS.TRANSITION_PENDING',
      confirmed: 'APPOINTMENTS.TRANSITION_CONFIRMED',
      attended: 'APPOINTMENTS.TRANSITION_ATTENDED',
      cancelled: 'APPOINTMENTS.TRANSITION_CANCELLED',
      absent: 'APPOINTMENTS.TRANSITION_ABSENT',
    };
    return this.translate.instant(keys[status]);
  }

  transitionTo(status: AppointmentStatus): void {
    if (!this.appointment || this.isTransitioning) {
      return;
    }

    const run = () => {
      this.isTransitioning = true;
      this.appointmentService
        .transition(this.appointment!.id, {
          status,
          version: this.appointment!.version,
        })
        .subscribe({
          next: (updated) => {
            this.appointment = updated;
            this.isTransitioning = false;
            this.toast.show(this.translate.instant('APPOINTMENTS.TRANSITION_SUCCESS'));
          },
          error: (error: HttpErrorResponse) => {
            this.isTransitioning = false;
            this.toast.show(
              this.translate.instant(httpErrorMessageKey(error, 'appointmentsTransition')),
              'err',
            );
          },
        });
    };

    if (status === 'cancelled') {
      this.confirmDialog
        .open({
          titleKey: 'APPOINTMENTS.CANCEL_TITLE',
          messageKey: 'APPOINTMENTS.CANCEL_MESSAGE',
          confirmKey: 'APPOINTMENTS.TRANSITION_CANCELLED',
          cancelKey: 'COMMON.CANCEL',
          danger: true,
        })
        .subscribe((confirmed) => {
          if (confirmed) {
            run();
          }
        });
      return;
    }

    run();
  }
}
