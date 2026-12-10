import { describe, expect, it } from 'vitest';

import {
  licenseDisplayLabel,
  professionalStatusInfo,
  titledFullName,
} from './professional-display';

describe('professional-display', () => {
  it('formats medical titled names by sex', () => {
    expect(
      titledFullName({
        firstName: 'Ana',
        lastName: 'Gómez',
        profession: 'medico',
        sex: 'F',
      }),
    ).toBe('Dra. Ana Gómez');
    expect(
      titledFullName({
        firstName: 'Juan',
        lastName: 'Pérez',
        profession: 'medico',
        sex: 'M',
      }),
    ).toBe('Dr. Juan Pérez');
  });

  it('formats license with jurisdiction', () => {
    expect(licenseDisplayLabel({ licenseNumber: '45231', licenseJurisdiction: 'CABA' })).toBe(
      'MP 45231 – CABA',
    );
    expect(licenseDisplayLabel({ licenseNumber: '67890', licenseJurisdiction: 'Nacional' })).toBe(
      'MN 67890',
    );
  });

  it('derives availability status', () => {
    expect(
      professionalStatusInfo({
        active: false,
        availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '10:00' }],
      }).status,
    ).toBe('inactive');
    expect(professionalStatusInfo({ active: true, availability: [] }).status).toBe('no_slots');
    expect(
      professionalStatusInfo({
        active: true,
        availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '10:00' }],
      }).status,
    ).toBe('active');
  });
});
