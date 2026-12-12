import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

import { db } from '../src/firebase.js';
import { SupabaseClinicalAttachmentStore } from '../src/clinical-attachment-store.js';
import { FirestoreClinicalRecordStore } from '../src/firestore-clinical-record-store.js';
import { FirestoreClinicalAuditStore } from '../src/firestore-clinical-audit-store.js';

const required = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_STORAGE_BUCKET', 'FIREBASE_PROJECT_ID'];
const missing = required.filter((key) => !process.env[key]?.trim());
if (process.env.APP_ENV !== 'staging' || process.env.GI26_STAGING_FIXTURE_ACK !== 'synthetic-only') {
  throw new Error('El smoke exige APP_ENV=staging y GI26_STAGING_FIXTURE_ACK=synthetic-only.');
}
if (missing.length) throw new Error(`Faltan variables de staging: ${missing.join(', ')}.`);
if (!process.env.FIREBASE_PROJECT_ID.toLowerCase().includes('staging')) {
  throw new Error('FIREBASE_PROJECT_ID no identifica un proyecto de staging; operación cancelada.');
}

const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});
const bucketName = process.env.SUPABASE_STORAGE_BUCKET;
const { data: bucket, error: bucketError } = await client.storage.getBucket(bucketName);
if (bucketError) throw new Error('No se pudo inspeccionar el bucket privado de staging.');
if (bucket.public) throw new Error('El bucket clínico de staging es público.');

const requiredMimeTypes = ['application/pdf', 'image/jpeg', 'image/png'];
if (!Array.isArray(bucket.allowed_mime_types)
  || [...bucket.allowed_mime_types].sort().join(',') !== [...requiredMimeTypes].sort().join(',')) {
  throw new Error('El bucket debe permitir exclusivamente PDF, JPEG y PNG.');
}
if (Number(bucket.file_size_limit) !== 10 * 1024 * 1024) {
  throw new Error('El límite real del bucket debe ser exactamente 10 MiB.');
}

const fixtureId = `gi26-smoke-${randomUUID()}`;
const patientId = `${fixtureId}-patient`;
const recordId = `${fixtureId}-record`;
const attachmentId = `${fixtureId}-attachment`;
const institutionId = `${fixtureId}-institution`;
const path = `clinical/${institutionId}/${patientId}/${recordId}/${attachmentId}.pdf`;
const pdf = Buffer.from('%PDF-1.4\n% GI26 SYNTHETIC STAGING FIXTURE\n');
const attachmentStore = new SupabaseClinicalAttachmentStore({ url: process.env.SUPABASE_URL, secretKey: process.env.SUPABASE_SECRET_KEY, bucket: bucketName, client });
const recordStore = new FirestoreClinicalRecordStore(db);
const auditStore = new FirestoreClinicalAuditStore(db);
const patientRef = db.collection('patients').doc(patientId);
let auditId;

try {
  await recordStore.create(patientId, {
    id: recordId, institutionId, patientId, professionalId: `${fixtureId}-professional`,
    authorName: 'Profesional Ficticio GI-26', type: 'observation',
    content: 'GI26_SYNTHETIC_STAGING_RECORD', appointmentId: `${fixtureId}-appointment`,
    correctsRecordId: null, version: 1, createdAt: new Date().toISOString(), createdBy: `${fixtureId}-user`
  });
  const before = (await patientRef.collection('clinicalRecords').doc(recordId).get()).data();
  await attachmentStore.save(path, pdf, { contentType: 'application/pdf' });
  await recordStore.addAttachment(patientId, recordId, {
    id: attachmentId, fileName: 'GI26_SYNTHETIC.pdf', contentType: 'application/pdf',
    size: pdf.length, path, uploadedAt: new Date().toISOString(), uploadedBy: `${fixtureId}-user`
  });
  const downloaded = await attachmentStore.read(path);
  if (!downloaded?.buffer.equals(pdf)) throw new Error('La descarga real no coincide con el fixture subido.');
  const after = (await patientRef.collection('clinicalRecords').doc(recordId).get()).data();
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('El documento clínico fue modificado al adjuntar metadatos.');

  const audit = await auditStore.append({ action: 'clinical-attachment.download', result: 'granted', reason: 'STAGING_SMOKE', actorUid: `${fixtureId}-user`, actorRole: 'professional', institutionId, patientId, professionalId: `${fixtureId}-professional`, appointmentId: `${fixtureId}-appointment`, recordId, attachmentId, requestId: fixtureId, occurredAt: new Date().toISOString() });
  auditId = audit.id;
  const publicUrl = client.storage.from(bucketName).getPublicUrl(path).data.publicUrl;
  const anonymousResponse = await fetch(publicUrl, { redirect: 'manual' });
  if (anonymousResponse.ok) throw new Error('El objeto clínico fue accesible sin autenticación.');

  console.log(JSON.stringify({ status: 'passed', fixtureType: 'synthetic', firebaseProjectId: process.env.FIREBASE_PROJECT_ID, bucket: bucketName, bucketPublic: false, upload: true, download: true, anonymousAccessDenied: true, immutableRecord: true, auditPersisted: true }));
} finally {
  await attachmentStore.delete(path);
  await db.recursiveDelete(patientRef);
  if (auditId) await db.collection('clinicalAccessAudit').doc(auditId).delete();
}
