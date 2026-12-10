import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule } from '@ngx-translate/core';

import { agendaStartTimesForDay } from '../core/appointment-availability';
import { APPOINTMENT_GRID_STEP_MINUTES } from '../core/appointment-lookahead';
import { professionalAppointmentDurationMinutes } from '../core/professional-appointment-duration';
import { titledFullName } from '../core/professional-display';
import { Appointment } from '../models/appointment';
import { Professional } from '../models/professional';

export interface OverbookingSlotDialogData {
  professional: Professional;
  defaultDateYmd: string;
  minDateYmd: string;
  appointments: Appointment[];
}

export interface OverbookingSlotDialogResult {
  dateYmd: string;
  startTime: string;
}

@Component({
  selector: 'app-overbooking-slot-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslateModule,
  ],
  templateUrl: './overbooking-slot-dialog.html',
  styleUrl: './overbooking-slot-dialog.css',
})
export class OverbookingSlotDialog implements OnInit {
  private readonly dialogRef = inject(
    MatDialogRef<OverbookingSlotDialog, OverbookingSlotDialogResult>,
  );
  readonly data = inject<OverbookingSlotDialogData>(MAT_DIALOG_DATA);
  private readonly formBuilder = inject(FormBuilder);

  readonly professionalLabel = titledFullName(this.data.professional);

  readonly form = this.formBuilder.nonNullable.group({
    dateYmd: [this.initialDateYmd(), [Validators.required, Validators.minLength(10)]],
    startTime: ['', Validators.required],
  });

  ngOnInit(): void {
    this.onDateChange();
  }

  timeOptions(): string[] {
    const dateYmd = this.form.controls.dateYmd.value;
    if (!dateYmd) {
      return [];
    }
    const duration = professionalAppointmentDurationMinutes(this.data.professional);
    return agendaStartTimesForDay({
      availability: this.data.professional.availability,
      dateYmd,
      durationMinutes: duration,
      stepMinutes: APPOINTMENT_GRID_STEP_MINUTES,
    });
  }

  hasAgendaOnSelectedDay(): boolean {
    return this.timeOptions().length > 0;
  }

  onDateChange(): void {
    const options = this.timeOptions();
    const current = this.form.controls.startTime.value;
    if (!options.includes(current)) {
      this.form.controls.startTime.setValue(options[0] ?? '');
    }
  }

  confirm(): void {
    if (this.form.invalid || !this.hasAgendaOnSelectedDay()) {
      this.form.markAllAsTouched();
      return;
    }
    const { dateYmd, startTime } = this.form.getRawValue();
    this.dialogRef.close({ dateYmd, startTime });
  }

  cancel(): void {
    this.dialogRef.close();
  }

  private initialDateYmd(): string {
    const { defaultDateYmd, minDateYmd } = this.data;
    return defaultDateYmd >= minDateYmd ? defaultDateYmd : minDateYmd;
  }
}
