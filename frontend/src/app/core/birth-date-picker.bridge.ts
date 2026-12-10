import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl } from '@angular/forms';

import {
  formatBirthDateFromDate,
  normalizeBirthDateInput,
  parseBirthDateToDate,
} from './birth-date.util';

function datesEqual(a: Date | null, b: Date | null): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function wireBirthDatePickerControls(
  birthDateControl: AbstractControl,
  pickerControl: FormControl<Date | null>,
  destroyRef: DestroyRef,
): { onBirthDateInputBlur: () => void } {
  const syncPickerFromBirthDate = (): void => {
    const parsed = parseBirthDateToDate(String(birthDateControl.value ?? ''));
    if (!datesEqual(pickerControl.value, parsed)) {
      pickerControl.setValue(parsed, { emitEvent: false });
    }
  };

  birthDateControl.valueChanges
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe(() => syncPickerFromBirthDate());

  pickerControl.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe((date) => {
    if (!date) {
      return;
    }
    const formatted = formatBirthDateFromDate(date);
    if (birthDateControl.value !== formatted) {
      birthDateControl.setValue(formatted, { emitEvent: true });
      birthDateControl.markAsDirty();
    }
  });

  syncPickerFromBirthDate();

  return {
    onBirthDateInputBlur: () => {
      const normalized = normalizeBirthDateInput(String(birthDateControl.value ?? ''));
      if (normalized !== birthDateControl.value) {
        birthDateControl.setValue(normalized, { emitEvent: true });
      }
      birthDateControl.markAsTouched();
      syncPickerFromBirthDate();
    },
  };
}
