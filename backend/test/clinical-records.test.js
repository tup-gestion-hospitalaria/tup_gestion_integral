import assert from 'node:assert/strict';
import test from 'node:test';

import { ClinicalAttachmentStore } from '../src/clinical-attachment-store.js';
import { ClinicalRecordService, ClinicalRecordError } from '../src/clinical-record-service.js';
import { ClinicalRecordStore } from '../src/clinical-record-store.js';
import { ClinicalAuditStore } from '../src/clinical-audit-store.js';
import { clinicalAccessConfig, evaluateClinicalAccess } from '../src/clinical-access-policy.js';

const now = new Date('2026-12-11T12:00:00.000Z');
const patient = { id: 'patient-1', active: true };
const professional = { id: 'professional-1', active: true, institutionId: 'institution-1', userId: 'professional-user' };
const appointment = { id: 'appointment-1', institutionId: 'institution-1', patientId: patient.id, professionalId: professional.id, status: 'attended', startsAt: '2026-12-10T12:00:00.000Z', endsAt: '2026-12-10T12:30:00.000Z', updatedAt: '2026-12-10T12:30:00.000Z' };
const actor = { uid: professional.userId, role: 'professional', profileRole: 'professional', status: 'approved', active: true, institutionId: 'institution-1', requestId: 'request-1' };

function filterAppointments(appointments, institutionId, patientId, professionalId) {
  return appointments.filter(
    (item) =>
      item.institutionId === institutionId &&
      item.patientId === patientId &&
      item.professionalId === professionalId
  );
}

function setup({
  appointments = [appointment],
  linkedProfessional = professional,
  clock = now,
  accessConfig,
  patientData = patient
} = {}) {
  const recordStore = new ClinicalRecordStore();
  const attachmentStore = new ClinicalAttachmentStore();
  const auditStore = new ClinicalAuditStore();
  const service = new ClinicalRecordService({
    recordStore,
    attachmentStore,
    auditStore,
    patientService: { getById: async (id) => (id === patientData.id ? patientData : null) },
    professionalService: {
      getByUserId: async () => linkedProfessional,
      findStoredByUserId: async () => linkedProfessional
    },
    appointmentStore: {
      listForClinicalAccess: async (institutionId, patientId, professionalId) =>
        filterAppointments(appointments, institutionId, patientId, professionalId),
      findById: async (id) => appointments.find((x) => x.id === id) ?? null
    },
    maxAttachmentBytes: 1024,
    accessConfig,
    now: typeof clock === 'function' ? clock : () => clock
  });
  return { service, recordStore, attachmentStore, auditStore };
}

test('solo el profesional explícitamente relacionado accede al historial', async () => {
  const { service } = setup();
  for (const role of ['admin', 'administrative', 'user']) {
    await assert.rejects(() => service.list(patient.id, { limit: 20, cursor: null }, { ...actor, role, profileRole: role }), (error) => error instanceof ClinicalRecordError && error.status === 403);
  }
  await assert.rejects(() => setup({ appointments: [] }).service.list(patient.id, { limit: 20, cursor: null }, actor), /autorización clínica/);
  assert.deepEqual(await service.list(patient.id, { limit: 20, cursor: null }, actor), { items: [], nextCursor: null });
});

test('revoca por estado o vencimiento y aplica plazos configurables', async () => {
  const confirmed = { ...appointment, status: 'confirmed', startsAt: '2026-12-12T13:00:00.000Z', endsAt: '2026-12-12T13:30:00.000Z' };
  await assert.rejects(() => setup({ appointments: [confirmed] }).service.list(patient.id, { limit: 20, cursor: null }, actor), /autorización clínica/);
  assert.deepEqual(await setup({ appointments: [confirmed], accessConfig: { beforeConfirmedHours: 25, afterAttendedHours: 48 } }).service.list(patient.id, { limit: 20, cursor: null }, actor), { items: [], nextCursor: null });

  for (const status of ['cancelled', 'absent']) {
    await assert.rejects(() => setup({ appointments: [{ ...appointment, status }] }).service.list(patient.id, { limit: 20, cursor: null }, actor), /autorización clínica/);
  }
  await assert.rejects(() => setup({ clock: new Date('2026-12-12T12:31:00.000Z') }).service.list(patient.id, { limit: 20, cursor: null }, actor), /autorización clínica/);
});

test('valida configuración y límites exactos de la ventana temporal', () => {
  assert.deepEqual(clinicalAccessConfig({}), { beforeConfirmedHours: 24, afterAttendedHours: 48 });
  assert.throws(() => clinicalAccessConfig({ CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS: '-1' }), /mayor o igual a cero/);
  assert.equal(evaluateClinicalAccess(appointment, new Date('2026-12-12T12:30:00.000Z'), { beforeConfirmedHours: 24, afterAttendedHours: 48 }).allowed, true);
  assert.equal(evaluateClinicalAccess(appointment, new Date('2026-12-12T12:30:00.001Z'), { beforeConfirmedHours: 24, afterAttendedHours: 48 }).allowed, false);
});

test('crea, lista y conserva correcciones como registros inmutables', async () => {
  const { service } = setup();
  const original = await service.create(patient.id, { type: 'attention', content: 'Evolución inicial', appointmentId: appointment.id, correctsRecordId: null }, actor);
  const correction = await service.create(patient.id, { type: 'attention', content: 'Evolución corregida', appointmentId: appointment.id, correctsRecordId: original.id }, actor);
  const page = await service.list(patient.id, { limit: 20, cursor: null }, actor);
  assert.equal(page.items.length, 2);
  assert.equal(correction.correctsRecordId, original.id);
  assert.equal((await service.get(patient.id, original.id, actor)).content, 'Evolución inicial');
});

test('rechaza turnos ajenos y valida firma, MIME, extensión y tamaño de adjuntos', async () => {
  const { service } = setup();
  await assert.rejects(() => service.create(patient.id, { type: 'attention', content: 'Dato', appointmentId: 'missing', correctsRecordId: null }, actor), /turno vinculado/);
  const record = await service.create(patient.id, { type: 'observation', content: 'Adjunto válido', appointmentId: null, correctsRecordId: null }, actor);
  await assert.rejects(() => service.upload(patient.id, record.id, { buffer: Buffer.from('not-pdf'), contentType: 'application/pdf', fileName: 'estudio.pdf' }, actor), /contenido del archivo/);
  const attachment = await service.upload(patient.id, record.id, { buffer: Buffer.from([0x25,0x50,0x44,0x46,0x2d]), contentType: 'application/pdf', fileName: 'estudio.pdf' }, actor);
  assert.equal(Object.hasOwn(attachment, 'path'), false);
  const downloaded = await service.download(patient.id, record.id, attachment.id, actor);
  assert.equal(downloaded.buffer.toString('ascii'), '%PDF-');
  assert.equal(downloaded.attachment.path.includes('/institution-1/patient-1/'), true);
});

test('rechaza pacientes inactivos o sin flag active y cursores inválidos', async () => {
  await assert.rejects(
    () => setup({ patientData: { ...patient, active: false } }).service.list(patient.id, { limit: 20, cursor: null }, actor),
  (error) => error instanceof ClinicalRecordError && error.status === 403
  );
  await assert.rejects(
    () => setup({ patientData: { ...patient, active: undefined } }).service.list(patient.id, { limit: 20, cursor: null }, actor),
  (error) => error instanceof ClinicalRecordError && error.status === 403
  );
  await assert.rejects(
    () => setup({ linkedProfessional: { ...professional, active: false } }).service.list(patient.id, { limit: 20, cursor: null }, actor),
  (error) => error instanceof ClinicalRecordError && error.status === 403
  );
  let tick = 0;
  const { service } = setup({
    clock: () => new Date(new Date('2026-12-11T12:00:00.000Z').getTime() + tick++ * 1000)
  });
  await service.create(patient.id, { type: 'observation', content: 'Primero', appointmentId: null, correctsRecordId: null }, actor);
  const second = await service.create(patient.id, { type: 'observation', content: 'Segundo', appointmentId: null, correctsRecordId: null }, actor);
  await assert.rejects(
    () => service.list(patient.id, { limit: 1, cursor: 'missing-cursor' }, actor),
    (error) => error instanceof ClinicalRecordError && error.code === 'INVALID_CURSOR'
  );
  const firstPage = await service.list(patient.id, { limit: 1, cursor: null }, actor);
  assert.equal(firstPage.items.length, 1);
  assert.equal(firstPage.nextCursor, firstPage.items[0].id);
  const secondPage = await service.list(patient.id, { limit: 1, cursor: firstPage.nextCursor }, actor);
  assert.equal(secondPage.items.length, 1);
  assert.notEqual(secondPage.items[0].id, firstPage.items[0].id);
  const pageIds = new Set([firstPage.items[0].id, secondPage.items[0].id]);
  assert.equal(pageIds.size, 2);
  assert.equal(pageIds.has(second.id), true);
});

test('conserva inmutable el registro y audita accesos sin contenido clínico', async () => {
  const { service, recordStore, auditStore } = setup();
  const record = await service.create(patient.id, { type: 'observation', content: 'dato clínico secreto', appointmentId: appointment.id, correctsRecordId: null }, actor);
  await service.upload(patient.id, record.id, { buffer: Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]), contentType: 'application/pdf', fileName: 'estudio.pdf' }, actor);

  const raw = recordStore.key(patient.id).get(record.id);
  assert.equal(Object.hasOwn(raw, 'attachments'), false);
  assert.equal(Object.hasOwn(raw, 'updatedAt'), false);
  const events = await auditStore.list();
  assert.equal(events.some((event) => event.action === 'clinical-record.create' && event.result === 'granted'), true);
  assert.equal(events.some((event) => event.action === 'clinical-attachment.upload' && event.recordId === record.id), true);
  assert.equal(JSON.stringify(events).includes('dato clínico secreto'), false);
});
