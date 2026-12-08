import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import {
  APPOINTMENT_TIMEZONE,
  addDaysYmd,
  formatYmd,
  weekRangeYmd,
} from '../../core/appointment-date';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { Appointment, AppointmentStatus } from '../../models/appointment';
import { Professional } from '../../models/professional';
import { ScheduleSlot } from '../../models/schedule';
import { AppointmentService } from '../../services/appointment.service';
import { ProfessionalService } from '../../services/professional.service';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-appointments',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslateModule, UiState],
  templateUrl: './appointments.html',
  styleUrl: './appointments.css',
})
export class AppointmentsPage implements OnInit {
  private readonly appointmentService = inject(AppointmentService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly translate = inject(TranslateService);

  readonly APPOINTMENT_TIMEZONE = APPOINTMENT_TIMEZONE;

  professionals: Professional[] = [];
  appointments: Appointment[] = [];
  professionalId = '';
  selectedDate = formatYmd(new Date());
  viewMode: 'day' | 'week' = 'day';
  isLoading = true;
  errorMessageKey = '';

  ngOnInit(): void {
    this.professionalService.getProfessionals({ active: true, limit: 50, page: 1 }).subscribe({
      next: (page) => {
        this.professionals = page.items;
        this.professionalId = this.professionals[0]?.id ?? '';
        this.loadAppointments();
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessageKey = httpErrorMessageKey(error, 'appointments');
        this.isLoading = false;
      },
    });
  }

  get selectedProfessional(): Professional | undefined {
    return this.professionals.find((item) => item.id === this.professionalId);
  }

  get dayAvailabilitySlots(): ScheduleSlot[] {
    const professional = this.selectedProfessional;
    if (!professional) {
      return [];
    }
    const dayOfWeek = new Date(`${this.selectedDate}T12:00:00`).getDay();
    const normalized = dayOfWeek === 0 ? 7 : dayOfWeek;
    return (professional.availability ?? []).filter((slot) => slot.dayOfWeek === normalized);
  }

  get dayAppointments(): Appointment[] {
    return this.appointments
      .filter((item) => item.date === this.selectedDate)
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt));
  }

  get weekDays(): { date: string }[] {
    const { from } = weekRangeYmd(this.selectedDate);
    return Array.from({ length: 7 }, (_, index) => ({ date: addDaysYmd(from, index) }));
  }

  appointmentsForDay(date: string): Appointment[] {
    return this.appointments
      .filter((item) => item.date === date)
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt));
  }

  setView(mode: 'day' | 'week'): void {
    this.viewMode = mode;
    this.loadAppointments();
  }

  loadAppointments(): void {
    if (!this.professionalId) {
      this.isLoading = false;
      return;
    }

    this.isLoading = true;
    this.errorMessageKey = '';

    const range =
      this.viewMode === 'week'
        ? weekRangeYmd(this.selectedDate)
        : { from: this.selectedDate, to: this.selectedDate };

    this.appointmentService
      .list({
        from: range.from,
        to: range.to,
        professionalId: this.professionalId,
        limit: 50,
        page: 1,
      })
      .subscribe({
        next: (page) => {
          this.appointments = page.items;
          this.isLoading = false;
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
}
