import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';

import {
  coerceDurationMinutes,
  dayScheduleFromContext,
  intervalPositionPercent,
  minutesToTime,
  MinuteInterval,
  timeToMinutes,
} from '../core/appointment-availability';
import { Appointment } from '../models/appointment';
import { ScheduleSlot } from '../models/schedule';

@Component({
  selector: 'app-appointment-day-chart',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './appointment-day-chart.html',
  styleUrl: './appointment-day-chart.css',
})
export class AppointmentDayChart {
  @Input({ required: true }) dateYmd!: string;
  @Input() availability: ScheduleSlot[] = [];
  @Input() appointments: Appointment[] = [];
  @Input() durationMinutes: number | string = 30;
  @Input() selectedStartTime = '';
  @Input() loading = false;
  @Input() excludeAppointmentId = '';

  @Output() readonly startTimeSelected = new EventEmitter<string>();

  get resolvedDurationMinutes(): number {
    return coerceDurationMinutes(this.durationMinutes);
  }

  get schedule() {
    return dayScheduleFromContext({
      availability: this.availability,
      appointments: this.appointments,
      dateYmd: this.dateYmd,
      durationMinutes: this.resolvedDurationMinutes,
      excludeAppointmentId: this.excludeAppointmentId || undefined,
    });
  }

  get hasAvailability(): boolean {
    return this.schedule.availability.length > 0 && this.schedule.range !== null;
  }

  get rangeStartLabel(): string {
    return this.schedule.range ? minutesToTime(this.schedule.range.startMinutes) : '';
  }

  get rangeEndLabel(): string {
    return this.schedule.range ? minutesToTime(this.schedule.range.endMinutes) : '';
  }

  segmentStyle(interval: MinuteInterval): Record<string, string> {
    const range = this.schedule.range;
    if (!range) {
      return {};
    }

    const { left, width } = intervalPositionPercent(interval, range);
    return {
      left: `${left}%`,
      width: `${width}%`,
    };
  }

  selectionStyle(): Record<string, string> | null {
    const range = this.schedule.range;
    if (!range || !this.selectedStartTime) {
      return null;
    }

    const startMinutes = timeToMinutes(this.selectedStartTime);
    const interval: MinuteInterval = {
      startMinutes,
      endMinutes: startMinutes + this.resolvedDurationMinutes,
    };

    const { left, width } = intervalPositionPercent(interval, range);
    return {
      left: `${left}%`,
      width: `${width}%`,
    };
  }

  selectStart(time: string): void {
    this.startTimeSelected.emit(time);
  }

  isSelected(time: string): boolean {
    return this.selectedStartTime === time;
  }
}
