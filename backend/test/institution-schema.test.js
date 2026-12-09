import assert from 'node:assert/strict';
import test from 'node:test';

import { getDeploymentInstitutionId } from '../src/deployment-institution.js';
import {
  normalizeStoredInstitution,
  validateInstitutionPatch
} from '../src/institution-schema.js';

test('acepta y normaliza datos de contacto institucionales válidos', () => {
  const result = validateInstitutionPatch({
    name: '  Hospital   Central  ',
    address: '  Calle  12   345  ',
    phone: ' +54 221 555-0101 ',
    email: ' CONTACTO@HOSPITAL.EXAMPLE '
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.value, {
    name: 'Hospital Central',
    address: 'Calle 12 345',
    phone: '+54 221 555-0101',
    email: 'contacto@hospital.example'
  });
});

test('rechaza nombre y datos de contacto inválidos', () => {
  for (const patch of [
    { name: 'A' },
    { name: null },
    { name: 123 },
    { name: {} },
    { name: [] },
    { address: 'X' },
    { phone: 'abc' },
    { email: 'sin-arroba' },
    { address: 123 },
    { phone: null },
    { email: [] }
  ]) {
    assert.equal(validateInstitutionPatch(patch).ok, false);
  }
});

test('rechaza openingHours nulo o no arreglo sin convertir tipos de franjas', () => {
  for (const openingHours of [
    null,
    '08:00-12:00',
    123,
    {},
    [{ dayOfWeek: '1', startTime: '08:00', endTime: '12:00' }],
    [{ dayOfWeek: 1, startTime: 800, endTime: '12:00' }],
    [{ dayOfWeek: 1, startTime: '08:00', endTime: 1200 }]
  ]) {
    assert.equal(validateInstitutionPatch({ openingHours }).ok, false);
  }

  assert.deepEqual(validateInstitutionPatch({ openingHours: [] }), {
    ok: true,
    value: { openingHours: [] }
  });
});

test('valida múltiples franjas, días sin atención, orden y solapamientos', () => {
  const valid = validateInstitutionPatch({
    openingHours: [
      { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
      { dayOfWeek: 1, startTime: '13:00', endTime: '18:00' },
      { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' }
    ]
  });
  assert.equal(valid.ok, true);

  assert.equal(validateInstitutionPatch({ openingHours: [] }).ok, true);
  assert.equal(
    validateInstitutionPatch({
      openingHours: [{ dayOfWeek: 1, startTime: '12:00', endTime: '08:00' }]
    }).ok,
    false
  );
  assert.equal(
    validateInstitutionPatch({
      openingHours: [
        { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 2, startTime: '11:59', endTime: '14:00' }
      ]
    }).ok,
    false
  );
});

test('normaliza documentos institucionales legados sin campos de contacto', () => {
  const institution = normalizeStoredInstitution({
    id: 'legacy',
    name: 'Institución existente',
    openingHours: []
  });

  assert.equal(institution.address, '');
  assert.equal(institution.phone, '');
  assert.equal(institution.email, '');
  assert.equal(institution.active, true);
});

test('INSTITUTION_ID acepta IDs seguros y rechaza rutas o valores ambiguos', () => {
  assert.equal(getDeploymentInstitutionId({ INSTITUTION_ID: ' inst-staging_01 ' }), 'inst-staging_01');
  assert.equal(getDeploymentInstitutionId({}), null);
  assert.throws(() => getDeploymentInstitutionId({ INSTITUTION_ID: 'institutions/prod' }));
  assert.throws(() => getDeploymentInstitutionId({ INSTITUTION_ID: '../prod' }));
});
