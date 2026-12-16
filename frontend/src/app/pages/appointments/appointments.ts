import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';

import { listAllAppointments } from '../../core/appointment-range-loader';
import { APPOINTMENT_TIMEZONE, formatYmd, weekRangeYmd } from '../../core/appointment-date';
import { listAllProfessionals } from '../../core/professional-page-loader';
import { titledFullName } from '../../core/professional-display';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Appointment, AppointmentStatus } from '../../models/appointment';
import { Professional } from '../../models/professional';
import { Specialty } from '../../models/specialty';
import { AppointmentService } from '../../services/appointment.service';
import { PatientService } from '../../services/patient.service';
import { ProfessionalService } from '../../services/professional.service';
import { SpecialtyService } from '../../services/specialty.service';
import { UiState } from '../../shared/ui-state';
import { AuthService } from '../../services/auth.service';

interface AgendaRow {
  appointment: Appointment;
  patientName: string;
  professionalName: string;
  notesPreview: string;
}

@Component({
  selector: 'app-appointments',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslateModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    UiState,
  ],
  templateUrl: './appointments.html',
  styleUrl: './appointments.css',
})
export class AppointmentsPage implements OnInit {
  private readonly appointmentService = inject(AppointmentService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly patientService = inject(PatientService);
  private readonly specialtyService = inject(SpecialtyService);
  private readonly translate = inject(TranslateService);
  readonly authService = inject(AuthService);

  readonly APPOINTMENT_TIMEZONE = APPOINTMENT_TIMEZONE;

  professionals: Professional[] = [];
  specialties: Specialty[] = [];
  rows: AgendaRow[] = [];

  selectedDate = formatYmd(new Date());
  viewMode: 'day' | 'week' = 'day';
  specialtyFilter = '';
  professionalFilter = '';
  statusFilter: '' | AppointmentStatus = '';

  isLoading = true;
  errorMessageKey = '';

  ngOnInit(): void {
    forkJoin({
      pros: listAllProfessionals(this.professionalService, { active: true }),
      specs: this.specialtyService.listSpecialties(true).pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ pros, specs }) => {
        this.professionals = pros;
        this.specialties = specs;
        this.loadAppointments();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey = httpErrorMessageKey(error, 'appointments');
        this.isLoading = false;
      },
    });
  }

  get filteredProfessionals(): Professional[] {
    if (!this.specialtyFilter) {
      return this.professionals;
    }
    return this.professionals.filter((item) => item.specialtyIds.includes(this.specialtyFilter));
  }

  setView(mode: 'day' | 'week'): void {
    this.viewMode = mode;
    this.loadAppointments();
  }

  onFiltersChange(): void {
    if (
      this.professionalFilter &&
      !this.filteredProfessionals.some((item) => item.id === this.professionalFilter)
    ) {
      this.professionalFilter = '';
    }
    this.loadAppointments();
  }

  newTurnQueryParams(): Record<string, string> {
    return this.professionalFilter ? { professionalId: this.professionalFilter } : {};
  }

  loadAppointments(): void {
    this.isLoading = true;
    this.errorMessageKey = '';
    this.rows = [];

    const range =
      this.viewMode === 'week'
        ? weekRangeYmd(this.selectedDate)
        : { from: this.selectedDate, to: this.selectedDate };

    const params = {
      from: range.from,
      to: range.to,
      limit: 50,
      page: 1,
      ...(this.professionalFilter ? { professionalId: this.professionalFilter } : {}),
      ...(this.specialtyFilter ? { specialtyId: this.specialtyFilter } : {}),
      ...(this.statusFilter ? { status: this.statusFilter } : {}),
    };

    listAllAppointments(this.appointmentService, params).subscribe({
      next: (items) => {
        this.buildRows(items);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey = httpErrorMessageKey(error, 'appointments');
        this.isLoading = false;
      },
    });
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

  private buildRows(appointments: Appointment[]): void {
    const sorted = [...appointments].sort((left, right) =>
      left.startsAt.localeCompare(right.startsAt),
    );

    const patientIds = [...new Set(sorted.map((item) => item.patientId))];

    const proMap = new Map(
      this.professionals.map((item) => [item.id, titledFullName(item)] as const),
    );

    const rowsFor = (patientMap: Map<string, string>): AgendaRow[] =>
      sorted.map((appointment) => {
        const notes = appointment.notes?.trim() || appointment.reason?.trim() || '';
        return {
          appointment,
          patientName: patientMap.get(appointment.patientId) ?? appointment.patientId,
          professionalName: proMap.get(appointment.professionalId) ?? appointment.professionalId,
          notesPreview: notes.length > 60 ? `${notes.slice(0, 60)}…` : notes,
        };
      });

    this.rows = rowsFor(new Map());

    if (patientIds.length === 0) {
      this.isLoading = false;
      return;
    }

    this.patientService
      .getPatientsByIds(patientIds)
      .pipe(
        finalize(() => {
          this.isLoading = false;
        }),
      )
      .subscribe((patients) => {
        const patientMap = new Map(
          [...patients.entries()].map(
            ([id, patient]) =>
              [id, patientDisplayName(patient.fullName, patient.lastName)] as const,
          ),
        );
        this.rows = rowsFor(patientMap);
      });
  }
}
