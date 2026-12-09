const BIRTH_DATE_DISPLAY_PATTERN = /^(\d{2})-(\d{2})-(\d{4})$/;

/** Accepts DD-MM-AAAA or 8 digits (DDMMAAAA); returns dashed form or trimmed text. */
export function normalizeBirthDateInput(value: string): string {
  const trimmed = String(value ?? '').trim();
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 2)}-${trimmed.slice(2, 4)}-${trimmed.slice(4)}`;
  }
  return trimmed;
}

export function formatBirthDateFromDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

export function parseBirthDateToDate(value: string): Date | null {
  const normalized = normalizeBirthDateInput(value);
  if (!isValidBirthDate(normalized)) {
    return null;
  }
  const match = normalized.match(BIRTH_DATE_DISPLAY_PATTERN);
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  return new Date(year, month - 1, day);
}

export function isValidBirthDate(value: string): boolean {
  const normalized = normalizeBirthDateInput(value);
  const match = normalized.match(BIRTH_DATE_DISPLAY_PATTERN);
  if (!match) {
    return false;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (year < 1900) {
    return false;
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false;
  }

  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const birthUtc = Date.UTC(year, month - 1, day);
  return birthUtc <= todayUtc;
}
