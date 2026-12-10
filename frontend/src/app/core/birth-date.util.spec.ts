import {
  formatBirthDateFromDate,
  isValidBirthDate,
  normalizeBirthDateInput,
  parseBirthDateToDate,
} from './birth-date.util';

describe('birth-date.util', () => {
  it('normalizes DDMMAAAA to DD-MM-AAAA', () => {
    expect(normalizeBirthDateInput('15031990')).toBe('15-03-1990');
  });

  it('keeps dashed input unchanged', () => {
    expect(normalizeBirthDateInput('15-03-1990')).toBe('15-03-1990');
  });

  it('validates compact and dashed forms', () => {
    expect(isValidBirthDate('15031990')).toBe(true);
    expect(isValidBirthDate('15-03-1990')).toBe(true);
    expect(isValidBirthDate('32011990')).toBe(false);
  });

  it('parses valid birth dates to local Date', () => {
    const date = parseBirthDateToDate('15031990');
    expect(date).not.toBeNull();
    expect(formatBirthDateFromDate(date!)).toBe('15-03-1990');
  });
});
