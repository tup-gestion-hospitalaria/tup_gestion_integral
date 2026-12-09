import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cuilCheckDigitFromBody,
  cuilValidationIssue,
  isValidCuil
} from '../src/cuil-utils.js';

test('cuilCheckDigitFromBody coincide con CUIL de prueba', () => {
  assert.equal(cuilCheckDigitFromBody('2011111111'), 2);
  assert.equal(isValidCuil('20111111112'), true);
});

test('rechaza verificador incorrecto', () => {
  assert.equal(cuilValidationIssue('20111111119'), 'checkDigit');
  assert.equal(isValidCuil('20111111112'), true);
});

test('rechaza prefijo no permitido', () => {
  assert.equal(cuilValidationIssue('99111111112'), 'prefix');
});

test('rechaza longitud distinta de 11', () => {
  assert.equal(cuilValidationIssue('2011111111'), 'length');
});