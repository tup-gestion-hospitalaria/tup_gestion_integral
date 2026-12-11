import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_SPECIALTIES } from '../src/default-specialties.js';
import { InstitutionService } from '../src/institution-service.js';
import { InstitutionStore } from '../src/institution-store.js';
import { SpecialtyService } from '../src/specialty-service.js';
import { SpecialtyStore } from '../src/specialty-store.js';
import { createAuditFields } from '../src/specialty-schema.js';

const institutionHours = [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }];

test('ensureDefaultSpecialties inserta el catálogo completo', async () => {
  const store = new SpecialtyStore();
  const service = new SpecialtyService(store);

  const result = await service.ensureDefaultSpecialties('inst-a', 'system');
  assert.equal(result.inserted, DEFAULT_SPECIALTIES.length);

  const listed = await service.listByInstitution('inst-a');
  assert.equal(listed.length, DEFAULT_SPECIALTIES.length);
  assert.ok(listed.every((item) => item.active));
  assert.ok(listed.every((item) => item.category));
});

test('ensureDefaultSpecialties es idempotente', async () => {
  const store = new SpecialtyStore();
  const service = new SpecialtyService(store);

  await service.ensureDefaultSpecialties('inst-a', 'system');
  const second = await service.ensureDefaultSpecialties('inst-a', 'system');
  assert.equal(second.inserted, 0);

  const listed = await service.listByInstitution('inst-a');
  assert.equal(listed.length, DEFAULT_SPECIALTIES.length);
});

test('ensureDefaultSpecialties no reactiva ni duplica un nombre existente inactivo', async () => {
  const audit = createAuditFields('admin');
  const store = new SpecialtyStore([
    {
      id: 'spec-cardio',
      institutionId: 'inst-a',
      name: 'Cardiología',
      category: 'Especialidades Clínicas',
      active: false,
      ...audit
    }
  ]);
  const service = new SpecialtyService(store);

  const result = await service.ensureDefaultSpecialties('inst-a', 'system');
  assert.equal(result.inserted, DEFAULT_SPECIALTIES.length - 1);

  const cardio = (await service.listByInstitution('inst-a')).find((item) => item.name === 'Cardiología');
  assert.equal(cardio?.id, 'spec-cardio');
  assert.equal(cardio?.active, false);
});

test('InstitutionService.create dispara la precarga de especialidades', async () => {
  const specialtyStore = new SpecialtyStore();
  const specialtyService = new SpecialtyService(specialtyStore);
  const institutionService = new InstitutionService(new InstitutionStore(), {
    onInstitutionCreated: async (institutionId, actorId) => {
      await specialtyService.ensureDefaultSpecialties(institutionId, actorId);
    }
  });

  const institution = await institutionService.create(
    {
      name: 'Hospital Test',
      active: true,
      openingHours: institutionHours
    },
    'admin-1'
  );

  const specialties = await specialtyService.listByInstitution(institution.id);
  assert.equal(specialties.length, DEFAULT_SPECIALTIES.length);
});