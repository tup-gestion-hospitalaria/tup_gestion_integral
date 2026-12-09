/** Pesos fijos para los primeros 10 dígitos (módulo 11). */
export const CUIL_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Prefijos habituales para personas físicas y jurídicas (AFIP / validaciones de nómina). */
export const CUIL_CUIT_ALLOWED_PREFIXES = [
  '20',
  '23',
  '24',
  '25',
  '26',
  '27',
  '30',
  '33',
  '34'
];

export function normalizeCuil(value) {
  return String(value ?? '').replace(/\D/g, '');
}

/**
 * Dígito verificador a partir de los primeros 10 dígitos.
 * 1) Sumar productos por pesos, resto módulo 11.
 * 2) Dígito = 11 - resto; si da 11 → 0; si da 10 → 9 (regla AFIP publicada).
 */
export function cuilCheckDigitFromBody(firstTenDigits) {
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

/** @returns {'length' | 'prefix' | 'checkDigit' | null} */
export function cuilValidationIssue(value) {
  const cuil = normalizeCuil(value);
  if (!cuil) {
    return null;
  }
  if (cuil.length !== 11) {
    return 'length';
  }

  const prefix = cuil.slice(0, 2);
  if (!CUIL_CUIT_ALLOWED_PREFIXES.includes(prefix)) {
    return 'prefix';
  }

  const expected = cuilCheckDigitFromBody(cuil.slice(0, 10));
  if (expected === null || Number(cuil[10]) !== expected) {
    return 'checkDigit';
  }

  return null;
}

export function isValidCuil(value) {
  return cuilValidationIssue(value) === null;
}