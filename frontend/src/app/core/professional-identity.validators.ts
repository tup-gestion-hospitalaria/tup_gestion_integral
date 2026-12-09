import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { isValidBirthDate as birthDateIsValid } from './birth-date.util';

export interface ProfessionalFieldError {
  messageKey: string;
  hintKey: string | null;
}

const CUIL_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

const CUIL_CUIT_ALLOWED_PREFIXES = new Set(['20', '23', '24', '25', '26', '27', '30', '33', '34']);

export function normalizeCuilDigits(value: string): string {
  return String(value ?? '').replace(/\D/g, '');
}

export function cuilCheckDigitFromBody(firstTenDigits: string): number | null {
  const body = String(firstTenDigits ?? '').replace(/\D/g, '');
  if (body.length !== 10) {
    return null;
  }

  let sum = 0;
  for (let index = 0; index < 10; index += 1) {
    sum += Number(body[index]) * CUIL_WEIGHTS[index];
  }

  const remainder = sum % 11;
  const fromModule = 11 - remainder;
  if (fromModule === 11) {
    return 0;
  }
  if (fromModule === 10) {
    return 9;
  }
  return fromModule;
}

export type CuilValidationIssue = 'length' | 'prefix' | 'checkDigit';

export function cuilValidationIssue(value: string): CuilValidationIssue | null {
  const cuil = normalizeCuilDigits(value);
  if (!cuil) {
    return null;
  }
  if (cuil.length !== 11) {
    return 'length';
  }

  const prefix = cuil.slice(0, 2);
  if (!CUIL_CUIT_ALLOWED_PREFIXES.has(prefix)) {
    return 'prefix';
  }

  const expected = cuilCheckDigitFromBody(cuil.slice(0, 10));
  if (expected === null || Number(cuil[10]) !== expected) {
    return 'checkDigit';
  }

  return null;
}

export function isValidCuil(value: string): boolean {
  return cuilValidationIssue(value) === null;
}

export function cuilValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const issue = cuilValidationIssue(String(control.value ?? ''));
    if (!issue) {
      return null;
    }
    if (issue === 'length') {
      return { cuilLength: true };
    }
    if (issue === 'prefix') {
      return { cuilPrefix: true };
    }
    return { cuilCheckDigit: true };
  };
}

export function birthDateValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    if (!value) {
      return null;
    }
    return birthDateIsValid(value) ? null : { birthDateFormat: true };
  };
}

export function documentNumberValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const digits = String(control.value ?? '').replace(/\D/g, '');
    if (!digits) {
      return null;
    }
    if (digits.length < 7 || digits.length > 11) {
      return { documentLength: true };
    }
    return null;
  };
}

export function professionalFieldError(
  field: string,
  errors: ValidationErrors | null,
): ProfessionalFieldError | null {
  if (!errors) {
    return null;
  }

  if (errors['required']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_REQUIRED',
      hintKey: null,
    };
  }

  if (errors['documentLength']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_DOCUMENT',
      hintKey: 'PROFESSIONALS.HINT_DOCUMENT',
    };
  }

  if (errors['cuilLength']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_CUIL_LENGTH',
      hintKey: 'PROFESSIONALS.HINT_CUIL',
    };
  }

  if (errors['cuilPrefix']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_CUIL_PREFIX',
      hintKey: 'PROFESSIONALS.HINT_CUIL_PREFIX',
    };
  }

  if (errors['cuilCheckDigit']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_CUIL_CHECK',
      hintKey: 'PROFESSIONALS.HINT_CUIL_CHECK',
    };
  }

  if (errors['birthDateFormat']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_BIRTH_DATE',
      hintKey: 'PROFESSIONALS.HINT_BIRTH_DATE',
    };
  }

  if (errors['email']) {
    return {
      messageKey: 'PROFESSIONALS.ERROR_EMAIL',
      hintKey: 'PROFESSIONALS.HINT_EMAIL',
    };
  }

  if (errors['minlength']) {
    if (field === 'licenseNumber') {
      return {
        messageKey: 'PROFESSIONALS.ERROR_LICENSE',
        hintKey: 'PROFESSIONALS.HINT_LICENSE',
      };
    }
    return {
      messageKey: 'PROFESSIONALS.ERROR_NAME_MIN',
      hintKey: 'PROFESSIONALS.HINT_NAME',
    };
  }

  return {
    messageKey: 'PROFESSIONALS.ERROR_REQUIRED',
    hintKey: null,
  };
}
