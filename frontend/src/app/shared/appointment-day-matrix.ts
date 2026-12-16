import { CommonModule } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import {
  dayScheduleFromContext,
  isoToMinutesInAppointmentTz,
  minutesToTime,
  timeToMinutes,
} from '../core/appointment-availability';
import { APPOINTMENT_TIMEZONE, formatAppointmentDayLabel } from '../core/appointment-date';
import { professionalAppointmentDurationMinutes } from '../core/professional-appointment-duration';
import { titledFullName, primarySpecialtyName } from '../core/professional-display';
import { Appointment } from '../models/appointment';
import { Professional } from '../models/professional';
import { Specialty } from '../models/specialty';

export interface AppointmentSlotSelection {
  dateYmd: string;
  professionalId: string;
  startTime: string;
}

export interface AppointmentMatrixPatientSummary {
  displayName: string;
  documentNumber: string;
}

type CellKind = 'off' | 'free' | 'busy';

interface MatrixCell {
  kind: CellKind;
  patientId?: string;
  reason?: string;
  notes?: string;
}

interface MatrixRow {
  professional: Professional;
  displayName: string;
  specialtyLabel: string;
  noAgenda: boolean;
  cells: MatrixCell[];
}

export function appointmentMatrixColumnTimes(
  professionals: Professional[],
  appointmentsByProfessional: Map<string, Appointment[]>,
  dateYmd: string,
  excludeAppointmentId?: string,
): string[] {
  const timesSet = new Set<string>();

  for (const professional of professionals) {
    const appointments = appointmentsByProfessional.get(professional.id) ?? [];
    const schedule = dayScheduleFromContext({
      availability: professional.availability,
      appointments,
      dateYmd,
      durationMinutes: professionalAppointmentDurationMinutes(professional),
      excludeAppointmentId,
    });

    for (const time of schedule.bookableTimes) {
      timesSet.add(time);
    }

    for (const item of appointments) {
      if (item.status !== 'pending' && item.status !== 'confirmed') continue;
      if (excludeAppointmentId && item.id === excludeAppointmentId) continue;
      if (item.date !== dateYmd) continue;
      timesSet.add(minutesToTime(isoToMinutesInAppointmentTz(item.startsAt)));
    }
  }

  return [...timesSet].sort((left, right) => timeToMinutes(left) - timeToMinutes(right));
}

@Component({
  selector: 'app-appointment-day-matrix',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatTooltipModule, TranslateModule],
  templateUrl: './appointment-day-matrix.html',
  styleUrl: './appointment-day-matrix.css',
})
export class AppointmentDayMatrix {
  private readonly translate = inject(TranslateService);

  dateYmd = input.required<string>();
  professionals = input.required<Professional[]>();
  appointmentsByProfessional = input.required<Map<string, Appointment[]>>();
  patientSummaries = input.required<Map<string, AppointmentMatrixPatientSummary>>();
  specialties = input<Specialty[]>([]);
  selectedSlot = input<AppointmentSlotSelection | null>(null);
  excludeAppointmentId = input<string | null>(null);
  readonly timezone = APPOINTMENT_TIMEZONE;

  slotSelected = output<AppointmentSlotSelection>();

  dayLabel(): string {
    return formatAppointmentDayLabel(this.dateYmd());
  }

  columnTimes(): string[] {
    return appointmentMatrixColumnTimes(
      this.professionals(),
      this.appointmentsByProfessional(),
      this.dateYmd(),
      this.excludeAppointmentId() ?? undefined,
    );
  }

  rows(): MatrixRow[] {
    const times = this.columnTimes();
    const specList = this.specialties();

    return this.professionals().map((professional) => {
      const appointments = this.appointmentsByProfessional().get(professional.id) ?? [];
      const duration = professionalAppointmentDurationMinutes(professional);
      const schedule = dayScheduleFromContext({
        availability: professional.availability,
        appointments,
        dateYmd: this.dateYmd(),
        durationMinutes: duration,
        excludeAppointmentId: this.excludeAppointmentId() ?? undefined,
      });

      if (schedule.availability.length === 0) {
        return {
          professional,
          displayName: titledFullName(professional),
          specialtyLabel: primarySpecialtyName(professional, specList),
          noAgenda: true,
          cells: [],
        };
      }

      const bookableSet = new Set(schedule.bookableTimes);
      const busyByStart = new Map<string, Appointment>();
      const excludeId = this.excludeAppointmentId();
      for (const item of appointments) {
        if (item.status !== 'pending' && item.status !== 'confirmed') {
          continue;
        }
        if (excludeId && item.id === excludeId) {
          continue;
        }
        if (item.date !== this.dateYmd()) {
          continue;
        }
        const start = minutesToTime(isoToMinutesInAppointmentTz(item.startsAt));
        busyByStart.set(start, item);
      }

      const cells: MatrixCell[] = times.map((startTime) => {
        const startMinutes = timeToMinutes(startTime);
        const fitsWindow = schedule.availability.some(
          (window) =>
            startMinutes >= window.startMinutes && startMinutes + duration <= window.endMinutes,
        );

        if (!fitsWindow) {
          return { kind: 'off' };
        }

        if (bookableSet.has(startTime)) {
          return { kind: 'free' };
        }

        const busy = busyByStart.get(startTime);
        if (busy) {
          return {
            kind: 'busy',
            patientId: busy.patientId,
            reason: busy.reason?.trim() ?? '',
            notes: busy.notes?.trim() ?? '',
          };
        }

        return { kind: 'off' };
      });

      return {
        professional,
        displayName: titledFullName(professional),
        specialtyLabel: primarySpecialtyName(professional, specList),
        noAgenda: false,
        cells,
      };
    });
  }

  isSelected(professionalId: string, startTime: string): boolean {
    const selected = this.selectedSlot();
    return (
      selected?.dateYmd === this.dateYmd() &&
      selected.professionalId === professionalId &&
      selected.startTime === startTime
    );
  }

  onFreeCell(row: MatrixRow, startTime: string): void {
    this.slotSelected.emit({
      dateYmd: this.dateYmd(),
      professionalId: row.professional.id,
      startTime,
    });
  }

  busyTooltip(cell: MatrixCell): string {
    if (cell.kind !== 'busy' || !cell.patientId) {
      return '';
    }

    const summary = this.patientSummaries().get(cell.patientId);
    if (!summary) {
      return this.translate.instant('APPOINTMENTS.MATRIX_BUSY_TOOLTIP_LOADING');
    }

    const lines = [
      this.translate.instant('APPOINTMENTS.MATRIX_BUSY_TOOLTIP_LINE_NAME', {
        name: summary.displayName,
      }),
      this.translate.instant('APPOINTMENTS.MATRIX_BUSY_TOOLTIP_LINE_DOCUMENT', {
        document: summary.documentNumber,
      }),
    ];

    const reason = cell.reason ?? '';
    const notes = cell.notes ?? '';
    if (reason) {
      lines.push(
        this.translate.instant('APPOINTMENTS.MATRIX_BUSY_TOOLTIP_LINE_REASON', { reason }),
      );
    }
    if (notes && notes !== reason) {
      lines.push(this.translate.instant('APPOINTMENTS.MATRIX_BUSY_TOOLTIP_LINE_NOTES', { notes }));
    }

    return lines.join('\n');
  }

  busyAriaLabel(cell: MatrixCell): string {
    const tooltip = this.busyTooltip(cell);
    const label = this.translate.instant('APPOINTMENTS.MATRIX_BUSY');
    return tooltip ? `${label}. ${tooltip.replace(/\n/g, '. ')}` : label;
  }
}
