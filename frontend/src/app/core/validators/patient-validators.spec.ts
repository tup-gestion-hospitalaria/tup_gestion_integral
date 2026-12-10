import { FormControl, FormGroup } from '@angular/forms';

import { isValidBirthDate } from '../birth-date.util';
import {
  normalizeDocumentNumber,
  normalizePatientFormValue,
  patientAffiliateNumberValidator,
  patientBirthDateValidator,
  patientDocumentValidator,
  patientEmailValidator,
  patientInsuranceNameValidator,
  patientPhoneValidator,
} from './patient-validators';

describe('patient validators', () => {
  describe('isValidBirthDate', () => {
    it('accepts a valid DD-MM-YYYY not in the future', () => {
      expect(isValidBirthDate('15-03-1990')).toBe(true);
    });

    it('rejects invalid format', () => {
      expect(isValidBirthDate('1990-03-15')).toBe(false);
      expect(isValidBirthDate('')).toBe(false);
    });

    it('rejects 29-02 on a non-leap year', () => {
      expect(isValidBirthDate('29-02-2023')).toBe(false);
    });

    it('accepts 29-02 on a leap year', () => {
      expect(isValidBirthDate('29-02-2000')).toBe(true);
    });

    it('rejects year before 1900', () => {
      expect(isValidBirthDate('01-01-1899')).toBe(false);
    });

    it('rejects a future date', () => {
      const future = new Date();
      future.setFullYear(future.getFullYear() + 1);
      const dd = String(future.getDate()).padStart(2, '0');
      const mm = String(future.getMonth() + 1).padStart(2, '0');
      const yyyy = String(future.getFullYear());
      expect(isValidBirthDate(`${dd}-${mm}-${yyyy}`)).toBe(false);
    });
  });

  describe('patientBirthDateValidator', () => {
    const validator = patientBirthDateValidator();

    it('requires a value', () => {
      expect(validator(new FormControl(''))).toEqual({ required: true });
    });

    it('rejects invalid dates', () => {
      expect(validator(new FormControl('32-13-2020'))).toEqual({ birthDateFormat: true });
    });
  });

  describe('patientDocumentValidator', () => {
    const validator = patientDocumentValidator();

    it('rejects too short and too long document numbers', () => {
      expect(validator(new FormControl('123456'))).toEqual({ documentFormat: true });
      expect(validator(new FormControl('123456789012'))).toEqual({ documentFormat: true });
    });

    it('accepts 7–11 digit documents after normalization', () => {
      expect(validator(new FormControl('30.123.456'))).toBeNull();
      expect(validator(new FormControl('1234567'))).toBeNull();
    });
  });

  describe('normalizeDocumentNumber', () => {
    it('strips spaces, dots and dashes', () => {
      expect(normalizeDocumentNumber('30.123.456')).toBe('30123456');
    });
  });

  describe('patientEmailValidator', () => {
    const validator = patientEmailValidator();

    it('rejects email without @', () => {
      expect(validator(new FormControl('not-an-email'))).toEqual({ emailFormat: true });
    });

    it('accepts a valid email', () => {
      expect(validator(new FormControl('ana@example.com'))).toBeNull();
    });
  });

  describe('patientPhoneValidator', () => {
    const validator = patientPhoneValidator();

    it('allows empty phone', () => {
      expect(validator(new FormControl(''))).toBeNull();
    });

    it('rejects fewer than 6 digits', () => {
      expect(validator(new FormControl('12345'))).toEqual({ phoneFormat: true });
    });
  });

  describe('insurance validators vs privateCare', () => {
    function groupWithPrivateCare(privateCare: boolean, insurance = '', affiliate = '') {
      const insuranceName = new FormControl(insurance);
      const affiliateNumber = new FormControl(affiliate);
      insuranceName.setValidators(patientInsuranceNameValidator());
      affiliateNumber.setValidators(patientAffiliateNumberValidator());
      const group = new FormGroup({
        privateCare: new FormControl(privateCare),
        insuranceName,
        affiliateNumber,
      });
      insuranceName.updateValueAndValidity();
      affiliateNumber.updateValueAndValidity();
      return group;
    }

    it('requires insurance and affiliate when not private care', () => {
      const group = groupWithPrivateCare(false, '', '');
      expect(group.get('insuranceName')!.errors).toEqual({ required: true });
      expect(group.get('affiliateNumber')!.errors).toEqual({ required: true });
    });

    it('skips insurance when private care', () => {
      const group = groupWithPrivateCare(true, '', '');
      expect(group.get('insuranceName')!.errors).toBeNull();
      expect(group.get('affiliateNumber')!.errors).toBeNull();
    });
  });

  describe('normalizePatientFormValue', () => {
    const base = {
      fullName: '  Ana   María  ',
      lastName: ' De   la   Vega ',
      documentNumber: '30.123.456',
      birthDate: '15-03-1990',
      email: ' ANA@EXAMPLE.COM ',
      phone: '+54 221 555-1234',
      contactPreference: 'email',
      contactHours: '',
      city: 'La Plata',
      country: 'Argentina',
      privateCare: false,
      insuranceName: 'OSDE',
      affiliateNumber: '123456',
      plan: '',
      picture: '',
      active: true,
    };

    it('collapses names, lowercases email and normalizes document', () => {
      const normalized = normalizePatientFormValue(base);
      expect(normalized.fullName).toBe('Ana María');
      expect(normalized.lastName).toBe('De la Vega');
      expect(normalized.email).toBe('ana@example.com');
      expect(normalized.documentNumber).toBe('30123456');
    });

    it('clears insurance fields when private care', () => {
      const normalized = normalizePatientFormValue({ ...base, privateCare: true });
      expect(normalized.insuranceName).toBe('');
      expect(normalized.affiliateNumber).toBe('');
      expect(normalized.plan).toBe('');
    });
  });
});
