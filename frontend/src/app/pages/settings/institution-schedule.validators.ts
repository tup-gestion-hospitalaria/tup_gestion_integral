import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function toMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

export const timeSlotValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const open = String(control.get('open')?.value ?? '').trim();
  const close = String(control.get('close')?.value ?? '').trim();

  if (!TIME_PATTERN.test(open) || !TIME_PATTERN.test(close)) {
    return { invalidTimeFormat: true };
  }

  if (toMinutes(open) >= toMinutes(close)) {
    return { invalidRange: true };
  }

  return null;
};

export const dayScheduleValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const enabled = Boolean(control.get('enabled')?.value);
  if (!enabled) {
    return null;
  }

  const rawSlots = control.get('slots')?.value as { open: string; close: string }[] | undefined;
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
    return { emptySlots: true };
  }

  const validSlots = rawSlots
    .filter((slot) => TIME_PATTERN.test(slot.open ?? '') && TIME_PATTERN.test(slot.close ?? ''))
    .map((slot) => ({
      open: toMinutes(slot.open),
      close: toMinutes(slot.close),
    }))
    .filter((slot) => slot.open < slot.close)
    .sort((a, b) => a.open - b.open);

  for (let i = 1; i < validSlots.length; i += 1) {
    if (validSlots[i].open < validSlots[i - 1].close) {
      return { overlappingSlots: true };
    }
  }

  return null;
};
