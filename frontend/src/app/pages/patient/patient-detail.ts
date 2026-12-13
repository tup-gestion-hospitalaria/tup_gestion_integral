import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { patientDisplayName } from '../../core/validators/patient-validators';
import { Patient } from '../../models/patient';
import { Appointment, AppointmentStatus } from '../../models/appointment';
import { Referral, ReferralStatus } from '../../models/referral';
import { AppointmentService } from '../../services/appointment.service';
import { PatientService } from '../../services/patient.service';
import { ReferralService } from '../../services/referral.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { UiState } from '../../shared/ui-state';
import { httpErrorMessageKey } from '../../core/http-error-message';

@Component({
  selector: 'app-patient-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, MatProgressSpinnerModule, TranslateModule, UiState],
  templateUrl: './patient-detail.html',
  styleUrl: './patient-ficha.css',
})
export class PatientDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly patientService = inject(PatientService);
  private readonly referralService = inject(ReferralService);
  private readonly appointmentService = inject(AppointmentService);
  private readonly userService = inject(UserService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);

  private readonly toast = inject(AppToastService);

  patient: Patient | null = null;
  referrals: Referral[] = [];
  referralsLoading = false;
  appointments: Appointment[] = [];
  appointmentsLoading = false;
  hasInstitution = false;
  isLoading = true;
  isDeleting = false;
  isRestoring = false;
  errorMessageKey = '';
  isAdmin = false;
  canAccessClinicalRecords = false;

  displayName(patient: Patient): string {
    return patientDisplayName(patient.fullName, patient.lastName);
  }

  contactPreferenceLabel(value: string | null | undefined): string {
    switch (value) {
      case 'call':
        return 'PATIENT.CONTACT_PREFERENCE_CALL';
      case 'whatsapp':
        return 'PATIENT.CONTACT_PREFERENCE_WHATSAPP';
      case 'email':
        return 'PATIENT.CONTACT_PREFERENCE_EMAIL';
      default:
        return 'PATIENT.CONTACT_PREFERENCE_NONE';
    }
  }

  ngOnInit(): void {
    this.userService.getMe().subscribe({
      next: (profile) => {
        this.isAdmin = profile.role === 'admin' || profile.role === 'administrative';
        this.hasInstitution = !!profile.institutionId;
        this.canAccessClinicalRecords =
          profile.status === 'approved' &&
          profile.active !== false &&
          profile.role === 'professional' &&
          !!profile.institutionId;
        this.loadPatient(this.isAdmin);
      },
      error: () => {
        this.isAdmin = false;
        this.loadPatient(false);
      },
    });
  }

  scheduleAppointment(): void {
    if (!this.patient) {
      return;
    }
    this.router.navigate(['/turnos/buscar'], {
      queryParams: { patientId: this.patient.id },
    });
  }

  appointmentStatusLabel(status: AppointmentStatus): string {
    const keys: Record<AppointmentStatus, string> = {
      pending: 'APPOINTMENTS.STATUS_PENDING',
      confirmed: 'APPOINTMENTS.STATUS_CONFIRMED',
      attended: 'APPOINTMENTS.STATUS_ATTENDED',
      cancelled: 'APPOINTMENTS.STATUS_CANCELLED',
      absent: 'APPOINTMENTS.STATUS_ABSENT',
    };
    return this.translate.instant(keys[status]);
  }

  referPatient(): void {
    if (!this.patient) {
      return;
    }
    this.router.navigate(['/pacientes', this.patient.id, 'derivar']);
  }

  referralStatusLabel(status: ReferralStatus): string {
    const keys: Record<ReferralStatus, string> = {
      draft: 'REFERRAL.STATUS_DRAFT',
      submitted: 'REFERRAL.STATUS_SUBMITTED',
      accepted: 'REFERRAL.STATUS_ACCEPTED',
      rejected: 'REFERRAL.STATUS_REJECTED',
      completed: 'REFERRAL.STATUS_COMPLETED',
      cancelled: 'REFERRAL.STATUS_CANCELLED',
    };
    return this.translate.instant(keys[status]);
  }

  editPatient(): void {
    if (!this.patient) {
      return;
    }
    this.router.navigate(['/items', this.patient.id, 'editar']);
  }

  deactivatePatient(): void {
    if (!this.patient) {
      return;
    }

    this.confirmDialog
      .confirmPatientDeactivate(this.displayName(this.patient))
      .subscribe((confirmed) => {
        if (!confirmed || !this.patient) {
          return;
        }

        const version = this.patient.version ?? 1;
        this.isDeleting = true;

        this.patientService.deactivatePatient(this.patient.id, version).subscribe({
          next: () => {
            this.isDeleting = false;
            this.toast.show(this.translate.instant('PATIENT.DEACTIVATE_SUCCESS'), 'ok');
            setTimeout(() => {
              this.router.navigate(['/items']);
            }, 800);
          },
          error: (error: HttpErrorResponse) => {
            this.isDeleting = false;
            if (error.status === 409) {
              this.toast.show(this.translate.instant('PATIENT.VERSION_CONFLICT'), 'err');
              this.reloadPatient();
              return;
            }
            this.toast.show(this.translate.instant('PATIENT.DEACTIVATE_ERROR'), 'err');
          },
        });
      });
  }

  restorePatient(): void {
    if (!this.patient || this.patient.active || !this.isAdmin || this.isRestoring) {
      return;
    }

    this.confirmDialog
      .open({
        titleKey: 'PATIENT.RESTORE_TITLE',
        messageKey: 'PATIENT.RESTORE_MESSAGE',
        messageParams: { name: this.displayName(this.patient) },
        confirmKey: 'PATIENT.RESTORE',
        cancelKey: 'PATIENT.CANCEL',
      })
      .subscribe((confirmed) => {
        if (!confirmed || !this.patient) {
          return;
        }

        this.isRestoring = true;
        this.patientService.restorePatient(this.patient.id, this.patient.version ?? 1).subscribe({
          next: (patient) => {
            this.patient = patient;
            this.isRestoring = false;
            this.toast.show(this.translate.instant('PATIENT.RESTORE_SUCCESS'), 'ok');
          },
          error: (error: HttpErrorResponse) => {
            this.isRestoring = false;
            this.toast.show(
              this.translate.instant(
                error.status === 409 ? 'PATIENT.VERSION_CONFLICT' : 'PATIENT.RESTORE_ERROR',
              ),
              'err',
            );
          },
        });
      });
  }

  private reloadPatient(): void {
    if (!this.patient) {
      return;
    }

    this.patientService.getPatient(this.patient.id).subscribe({
      next: (patient) => {
        this.patient = patient;
      },
    });
  }

  private loadPatient(includeDeleted: boolean): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.patientService.getPatient(id, { includeDeleted }).subscribe({
      next: (patient) => {
        this.patient = patient;
        this.isLoading = false;
        this.loadReferrals(patient.id);
        if (this.hasInstitution) {
          this.loadAppointments(patient.id);
        }
      },
      error: (error: HttpErrorResponse) => {
        this.isLoading = false;
        this.errorMessageKey = httpErrorMessageKey(error, 'patient');
      },
    });
  }

  private loadAppointments(patientId: string): void {
    this.appointmentsLoading = true;
    this.appointmentService.list({ patientId, page: 1, limit: 50 }).subscribe({
      next: (page) => {
        this.appointments = page.items;
        this.appointmentsLoading = false;
      },
      error: () => {
        this.appointments = [];
        this.appointmentsLoading = false;
      },
    });
  }

  private loadReferrals(patientId: string): void {
    this.referralsLoading = true;
    this.referralService.list({ patientId }).subscribe({
      next: (referrals) => {
        this.referrals = referrals;
        this.referralsLoading = false;
      },
      error: () => {
        this.referrals = [];
        this.referralsLoading = false;
      },
    });
  }
}
