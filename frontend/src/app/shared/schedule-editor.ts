import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { TranslateModule } from '@ngx-translate/core';

import { ScheduleSlot } from '../models/schedule';

const DAY_KEYS = [1, 2, 3, 4, 5, 6, 7] as const;

@Component({
  selector: 'app-schedule-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, MatInputModule, MatButtonModule, TranslateModule],
  templateUrl: './schedule-editor.html',
  styleUrl: './schedule-editor.css',
})
export class ScheduleEditor {
  @Input({ required: true }) slots!: ScheduleSlot[];
  @Input() referenceSlots: ScheduleSlot[] = [];
  @Input() readonly = false;
  @Output() readonly slotsChange = new EventEmitter<ScheduleSlot[]>();

  readonly days = DAY_KEYS;

  slotsForDay(day: number): ScheduleSlot[] {
    return this.slots.filter((slot) => slot.dayOfWeek === day);
  }

  dayLabel(day: number): string {
    return `SCHEDULE.DAY_${day}`;
  }

  addSlot(day: number): void {
    if (this.readonly) {
      return;
    }

    this.slots.push({
      dayOfWeek: day,
      startTime: '08:00',
      endTime: '12:00',
    });
    this.notifyChange();
  }

  removeSlot(slot: ScheduleSlot): void {
    if (this.readonly) {
      return;
    }

    const index = this.slots.indexOf(slot);
    if (index >= 0) {
      this.slots.splice(index, 1);
      this.notifyChange();
    }
  }

  notifyChange(): void {
    this.slotsChange.emit(this.slots.map((slot) => ({ ...slot })));
  }

  isOutsideReference(slot: ScheduleSlot): boolean {
    if (!this.referenceSlots.length) {
      return false;
    }

    const references = this.referenceSlots.filter((item) => item.dayOfWeek === slot.dayOfWeek);
    if (!references.length) {
      return true;
    }

    const toMinutes = (value: string) => {
      const [hours, minutes] = value.split(':').map(Number);
      return hours * 60 + minutes;
    };

    const start = toMinutes(slot.startTime);
    const end = toMinutes(slot.endTime);

    return !references.some((reference) => {
      const refStart = toMinutes(reference.startTime);
      const refEnd = toMinutes(reference.endTime);
      return start >= refStart && end <= refEnd;
    });
  }
}
