import {
  cuilCheckDigitFromBody,
  cuilValidationIssue,
  isValidCuil,
} from './professional-identity.validators';

describe('CUIL/CUIT validation', () => {
  it('calcula dígito verificador módulo 11', () => {
    expect(cuilCheckDigitFromBody('2011111111')).toBe(2);
    expect(isValidCuil('20111111112')).toBe(true);
  });

  it('rechaza verificador incorrecto', () => {
    expect(cuilValidationIssue('20111111119')).toBe('checkDigit');
  });

  it('rechaza prefijo inválido', () => {
    expect(cuilValidationIssue('99111111112')).toBe('prefix');
  });

  it('acepta CUIL de ejemplo de tests', () => {
    expect(isValidCuil('27301234568')).toBe(true);
  });
});
