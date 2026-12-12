import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';
import { cert, deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

import { waitForApiDeployment } from '../src/deploy-smoke.js';

const required = [
  'BASE_URL', 'EXPECTED_COMMIT_SHA', 'FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_WEB_API_KEY',
  'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_STORAGE_BUCKET'
];
const missing = required.filter((key) => !process.env[key]?.trim());
if (process.env.APP_ENV !== 'staging' || process.env.GI26_STAGING_FIXTURE_ACK !== 'synthetic-only') {
  throw new Error('El smoke exige APP_ENV=staging y GI26_STAGING_FIXTURE_ACK=synthetic-only.');
}
if (missing.length) throw new Error(`Faltan variables de staging: ${missing.join(', ')}.`);

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
const projectId = String(serviceAccount.project_id ?? '');
if (!projectId.toLowerCase().includes('staging')) {
  throw new Error('La cuenta Firebase no pertenece a un proyecto de staging; operación cancelada.');
}

const baseUrl = process.env.BASE_URL.replace(/\/$/, '');
const fixtureId = `gi26-smoke-${randomUUID()}`;
const institutionId = `${fixtureId}-institution`;
const patientId = `${fixtureId}-patient`;
const professionalId = `${fixtureId}-professional`;
const appointmentId = `${fixtureId}-appointment`;
const clinicalContent = 'GI26_SYNTHETIC_CLINICAL_CONTENT';
const fileName = 'GI26_SYNTHETIC_ATTACHMENT.pdf';
const pdf = Buffer.from('%PDF-1.4\n% GI26 SYNTHETIC STAGING FIXTURE\n');
const password = `Gi26!${randomBytes(18).toString('base64url')}aA1`;
const app = initializeApp({ credential: cert(serviceAccount), projectId }, fixtureId);
const auth = getAuth(app);
const db = getFirestore(app);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});
const bucketName = process.env.SUPABASE_STORAGE_BUCKET.trim();
const createdUsers = [];
let attachmentPath = null;

function iso(offsetMs = 0) { return new Date(Date.now() + offsetMs).toISOString(); }

async function signIn(email) {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(process.env.FIREBASE_WEB_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );
  const payload = await response.json();
  assert.equal(response.status, 200, `Firebase Auth rechazó el login sintético: ${payload.error?.message ?? response.status}`);
  return payload.idToken;
}

async function createActor(role, suffix, { linked = false } = {}) {
  const email = `${fixtureId}-${suffix}@example.test`;
  const user = await auth.createUser({ email, password, displayName: `GI26 ${suffix}` });
  createdUsers.push(user.uid);
  await auth.setCustomUserClaims(user.uid, { role });
  await db.collection('users').doc(user.uid).set({
    email, displayName: `GI26 ${suffix}`, photoUrl: null, role, status: 'approved', active: true,
    institutionId, createdAt: iso(), createdBy: fixtureId, updatedAt: iso(), updatedBy: fixtureId
  });
  if (linked) {
    await db.collection('professionals').doc(professionalId).set({
      institutionId, userId: user.uid, firstName: 'Profesional', lastName: 'Sintético GI26',
      active: true, createdAt: iso(), createdBy: fixtureId, updatedAt: iso(), updatedBy: fixtureId
    });
    await db.collection('professionalUsers').doc(user.uid).set({ professionalId });
  }
  return { uid: user.uid, email, token: await signIn(email) };
}

async function api(path, { token, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body)
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  const text = buffer.toString('utf8');
  let payload = text;
  try { payload = text ? JSON.parse(text) : null; } catch { /* respuesta no JSON */ }
  return { response, payload, buffer };
}

async function expectDenied(path, token, label) {
  const result = await api(path, { token });
  assert.equal(result.response.status, 403, `${label}: se esperaba HTTP 403.`);
  const serialized = JSON.stringify(result.payload);
  assert.equal(serialized.includes(clinicalContent), false, `${label}: la respuesta expuso contenido clínico.`);
  assert.equal(serialized.includes(fileName), false, `${label}: la respuesta expuso el nombre del adjunto.`);
}

async function setAppointment(fields) {
  await db.collection('appointments').doc(appointmentId).set({
    institutionId, patientId, professionalId, status: 'confirmed',
    startsAt: iso(60 * 60 * 1000), endsAt: iso(2 * 60 * 60 * 1000), updatedAt: iso(), ...fields
  });
}

async function assertDirectFirestoreDenied(token, role) {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/patients/${encodeURIComponent(patientId)}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 403, `Firestore permitió lectura directa al rol ${role}.`);
}

async function deleteAuditFixtures() {
  const snapshot = await db.collection('clinicalAccessAudit').where('patientId', '==', patientId).get();
  for (let offset = 0; offset < snapshot.docs.length; offset += 400) {
    const batch = db.batch();
    for (const document of snapshot.docs.slice(offset, offset + 400)) batch.delete(document.ref);
    await batch.commit();
  }
}

try {
  await waitForApiDeployment({
    baseUrl, expectedCommitSha: process.env.EXPECTED_COMMIT_SHA,
    expectedAppEnv: 'staging', attempts: 1, delayMs: 1
  });

  const { data: bucket, error: bucketError } = await supabase.storage.getBucket(bucketName);
  if (bucketError) throw new Error('No se pudo inspeccionar el bucket existente de staging.');
  assert.equal(bucket.public, false, 'El bucket clínico de staging es público.');
  assert.deepEqual(
    [...(bucket.allowed_mime_types ?? [])].sort(),
    ['application/pdf', 'image/jpeg', 'image/png'].sort(),
    'El bucket debe admitir exclusivamente PDF, JPEG y PNG.'
  );
  assert.equal(Number(bucket.file_size_limit), 10 * 1024 * 1024, 'El bucket debe limitar archivos a 10 MiB.');

  const professional = await createActor('professional', 'professional', { linked: true });
  const unlinked = await createActor('professional', 'unlinked');
  const administrative = await createActor('administrative', 'administrative');
  const admin = await createActor('admin', 'admin');
  const recordsPath = `/api/v1/patients/${patientId}/clinical-records`;

  await db.collection('patients').doc(patientId).set({
    institutionId, fullName: 'Paciente Sintético', lastName: 'GI26', documentNumber: fixtureId,
    active: true, createdAt: iso(), createdBy: fixtureId
  });
  await setAppointment({});

  await expectDenied(recordsPath, admin.token, 'rol admin');
  await expectDenied(recordsPath, administrative.token, 'rol administrativo');
  await expectDenied(recordsPath, unlinked.token, 'profesional sin relación');

  const createdResult = await api(recordsPath, {
    token: professional.token, method: 'POST',
    body: { type: 'attention', content: clinicalContent, appointmentId }
  });
  assert.equal(createdResult.response.status, 201, 'No se pudo crear el registro clínico por API.');
  const record = createdResult.payload;
  const recordRef = db.collection('patients').doc(patientId).collection('clinicalRecords').doc(record.id);
  const original = (await recordRef.get()).data();
  assert.equal(original.content, clinicalContent, 'Firestore no contiene el registro clínico sintético.');

  const listResult = await api(recordsPath, { token: professional.token });
  assert.equal(listResult.response.status, 200, 'No se pudo consultar el historial clínico.');
  assert.equal(listResult.payload.items.some((item) => item.id === record.id), true, 'El historial no devolvió el registro creado.');

  const correctionResult = await api(recordsPath, {
    token: professional.token, method: 'POST',
    body: { type: 'attention', content: `${clinicalContent}_CORRECTION`, appointmentId, correctsRecordId: record.id }
  });
  assert.equal(correctionResult.response.status, 201, 'No se pudo crear una corrección append-only.');
  assert.equal((await recordRef.get()).data().content, clinicalContent, 'La corrección alteró el registro original.');

  const mutationResult = await api(`${recordsPath}/${record.id}`, {
    token: professional.token, method: 'PATCH', body: { content: 'MUTATION_NOT_ALLOWED' }
  });
  assert.ok([404, 405].includes(mutationResult.response.status), 'Existe una ruta de mutación del registro clínico.');

  const uploadResult = await api(`${recordsPath}/${record.id}/attachments`, {
    token: professional.token, method: 'POST', body: pdf,
    headers: { 'Content-Type': 'application/pdf', 'X-File-Name': fileName }
  });
  assert.equal(uploadResult.response.status, 201, 'Falló la carga del adjunto por API.');
  const attachment = uploadResult.payload;
  assert.equal(Object.hasOwn(attachment, 'path'), false, 'La API expuso la ruta interna del adjunto.');
  const persistedAttachmentSnap = await recordRef.collection('attachments').doc(attachment.id).get();
  attachmentPath = persistedAttachmentSnap.data()?.path ?? null;
  assert.equal(typeof attachmentPath, 'string', 'Firestore no persistió la ruta interna del adjunto.');
  assert.equal(JSON.stringify(attachment).includes('signedUrl'), false, 'La API expuso una URL firmada.');
  assert.equal(JSON.stringify(attachment).includes('publicUrl'), false, 'La API expuso una URL pública.');
  assert.deepEqual((await recordRef.get()).data(), original, 'Adjuntar modificó el documento clínico inmutable.');
  assert.equal((await recordRef.collection('attachments').doc(attachment.id).get()).exists, true, 'Firestore no persistió los metadatos separados.');

  const downloadResult = await api(`${recordsPath}/${record.id}/attachments/${attachment.id}/download`, { token: professional.token });
  assert.equal(downloadResult.response.status, 200, 'Falló la descarga autorizada del adjunto.');
  assert.deepEqual(downloadResult.buffer, pdf, 'El adjunto descargado no coincide con el subido.');
  assert.match(downloadResult.response.headers.get('cache-control') ?? '', /private,\s*no-store/i, 'La descarga no impide cache compartida.');

  const previewResult = await api(`${recordsPath}/${record.id}/attachments/${attachment.id}/preview`, { token: professional.token });
  assert.equal(previewResult.response.status, 200, 'Falló la vista previa autorizada.');
  assert.match(previewResult.response.headers.get('content-disposition') ?? '', /^inline;/i, 'La vista previa no usa disposición inline.');

  const publicUrl = supabase.storage.from(bucketName).getPublicUrl(attachmentPath).data.publicUrl;
  assert.equal((await fetch(publicUrl, { redirect: 'manual' })).ok, false, 'Supabase permitió acceso anónimo directo al objeto.');
  for (const [role, actor] of [['professional', professional], ['admin', admin], ['administrative', administrative]]) {
    await assertDirectFirestoreDenied(actor.token, role);
  }

  await setAppointment({ status: 'cancelled' });
  await expectDenied(`${recordsPath}/${record.id}`, professional.token, 'turno cancelado');
  await setAppointment({ status: 'absent' });
  await expectDenied(recordsPath, professional.token, 'turno ausente');
  await setAppointment({ status: 'confirmed', startsAt: iso((24 * 60 + 2) * 60 * 1000), endsAt: iso((25 * 60 + 2) * 60 * 1000) });
  await expectDenied(recordsPath, professional.token, 'antes de apertura 24 h');
  await setAppointment({ status: 'confirmed', startsAt: iso((23 * 60 + 58) * 60 * 1000), endsAt: iso((24 * 60 + 58) * 60 * 1000) });
  assert.equal((await api(recordsPath, { token: professional.token })).response.status, 200, 'La ventana confirmada no abrió 24 h antes.');
  await setAppointment({ status: 'confirmed', startsAt: iso(-2 * 60 * 60 * 1000), endsAt: iso(-60 * 60 * 1000) });
  await expectDenied(recordsPath, professional.token, 'turno confirmado vencido');
  await setAppointment({ status: 'attended', startsAt: iso(-49 * 60 * 60 * 1000), endsAt: iso(-48.5 * 60 * 60 * 1000), attendedAt: iso(-(47 * 60 + 58) * 60 * 1000) });
  assert.equal((await api(recordsPath, { token: professional.token })).response.status, 200, 'La ventana posterior no permaneció abierta 48 h.');
  await setAppointment({ status: 'attended', startsAt: iso(-50 * 60 * 60 * 1000), endsAt: iso(-49.5 * 60 * 60 * 1000), attendedAt: iso(-(48 * 60 + 2) * 60 * 1000) });
  await expectDenied(recordsPath, professional.token, 'vencimiento 48 h después');

  await setAppointment({});
  await db.collection('professionals').doc(professionalId).update({ active: false });
  await expectDenied(recordsPath, professional.token, 'profesional inactivo');
  await db.collection('professionals').doc(professionalId).update({ active: true });

  const auditSnapshot = await db.collection('clinicalAccessAudit').where('patientId', '==', patientId).get();
  const auditEvents = auditSnapshot.docs.map((document) => document.data());
  assert.ok(auditEvents.some((event) => event.result === 'granted' && event.action === 'clinical-record.create'), 'Falta auditoría del alta clínica.');
  assert.ok(auditEvents.some((event) => event.result === 'granted' && event.action === 'clinical-attachment.download'), 'Falta auditoría de descarga.');
  assert.ok(auditEvents.some((event) => event.result === 'denied'), 'Falta auditoría de accesos denegados.');
  const serializedAudit = JSON.stringify(auditEvents);
  assert.equal(serializedAudit.includes(clinicalContent), false, 'La auditoría expuso contenido clínico.');
  assert.equal(serializedAudit.includes(fileName), false, 'La auditoría expuso nombres de adjuntos.');

  console.log(JSON.stringify({
    status: 'passed', fixtureType: 'synthetic', commitSha: process.env.EXPECTED_COMMIT_SHA,
    firebaseProjectId: projectId, bucket: bucketName, bucketPublic: false,
    bucketMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], bucketMaxBytes: 10 * 1024 * 1024,
    clinicalHistory: true, uploadDownloadPreview: true,
    rolesDenied: ['admin', 'administrative', 'unlinked-professional', 'inactive-professional'],
    revocation: ['cancelled', 'absent', 'expired'],
    windows: { beforeConfirmedHours: 24, afterAttendedHours: 48, provisional: true },
    immutableRecord: true, auditPersistedWithoutClinicalContent: true,
    directFirestoreDenied: true, anonymousSupabaseDenied: true
  }));
} finally {
  const cleanupErrors = [];
  if (attachmentPath) {
    try {
      const { error } = await supabase.storage.from(bucketName).remove([attachmentPath]);
      if (error) throw error;
    } catch (error) { cleanupErrors.push(error); }
  }
  for (const operation of [
    () => deleteAuditFixtures(),
    () => db.recursiveDelete(db.collection('patients').doc(patientId)),
    () => db.collection('appointments').doc(appointmentId).delete(),
    () => db.collection('professionals').doc(professionalId).delete()
  ]) {
    try { await operation(); } catch (error) { cleanupErrors.push(error); }
  }
  for (const uid of createdUsers) {
    for (const operation of [
      () => db.collection('professionalUsers').doc(uid).delete(),
      () => db.collection('users').doc(uid).delete(),
      () => auth.deleteUser(uid)
    ]) {
      try { await operation(); } catch (error) { cleanupErrors.push(error); }
    }
  }
  await deleteApp(app);
  if (cleanupErrors.length) {
    throw new Error(`Falló la limpieza completa de ${cleanupErrors.length} operaciones de fixtures sintéticos GI-26.`);
  }
}
