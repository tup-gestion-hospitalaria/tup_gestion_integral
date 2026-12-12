import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FirebaseClinicalAttachmentStore,
  SupabaseClinicalAttachmentStore
} from '../src/clinical-attachment-store.js';
import { createClinicalAttachmentStore } from '../src/clinical-attachment-store-factory.js';

function fakeSupabase({ uploadError = null, downloadError = null, removeError = null } = {}) {
  const calls = [];
  const objectApi = {
    async upload(path, body, options) {
      calls.push({ operation: 'upload', path, body: Buffer.from(body), options });
      return { data: uploadError ? null : { path }, error: uploadError };
    },
    async download(path) {
      calls.push({ operation: 'download', path });
      return {
        data: downloadError ? null : new Blob([Buffer.from('%PDF-')], { type: 'application/pdf' }),
        error: downloadError
      };
    },
    async remove(paths) {
      calls.push({ operation: 'remove', paths });
      return { data: removeError ? null : [], error: removeError };
    }
  };
  return {
    calls,
    client: { storage: { from(bucket) { calls.push({ operation: 'from', bucket }); return objectApi; } } }
  };
}

test('staging selecciona Supabase privado y local conserva Firebase Emulator', () => {
  const firebaseBucket = { file() {} };
  const fake = fakeSupabase();
  const staging = createClinicalAttachmentStore({
    environment: {
      APP_ENV: 'staging',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'server-only-secret',
      SUPABASE_STORAGE_BUCKET: 'clinical-documents'
    },
    firebaseBucket,
    supabaseClient: fake.client
  });
  const local = createClinicalAttachmentStore({
    environment: { APP_ENV: 'development' },
    firebaseBucket
  });
  assert.ok(staging instanceof SupabaseClinicalAttachmentStore);
  assert.ok(local instanceof FirebaseClinicalAttachmentStore);
});

test('Supabase carga, descarga y elimina sin producir URLs públicas', async () => {
  const fake = fakeSupabase();
  const store = new SupabaseClinicalAttachmentStore({
    url: 'https://example.supabase.co',
    secretKey: 'server-only-secret',
    bucket: 'clinical-documents',
    client: fake.client
  });
  const path = 'clinical/inst/patient/record/file.pdf';
  await store.save(path, Buffer.from('%PDF-'), { contentType: 'application/pdf' });
  const downloaded = await store.read(path);
  await store.delete(path);
  assert.equal(downloaded.buffer.toString(), '%PDF-');
  assert.deepEqual(fake.calls.filter((call) => call.operation === 'from').map((call) => call.bucket), [
    'clinical-documents',
    'clinical-documents',
    'clinical-documents'
  ]);
  assert.equal(fake.calls.some((call) => /public|signed/i.test(call.operation)), false);
  assert.deepEqual(fake.calls.find((call) => call.operation === 'upload').options, {
    contentType: 'application/pdf',
    cacheControl: '0',
    upsert: false
  });
});

test('los errores no exponen la clave secreta ni la respuesta del proveedor', async () => {
  const secret = 'server-only-secret';
  const fake = fakeSupabase({ uploadError: { statusCode: 500, message: `provider leaked ${secret}` } });
  const store = new SupabaseClinicalAttachmentStore({
    url: 'https://example.supabase.co',
    secretKey: secret,
    bucket: 'clinical-documents',
    client: fake.client
  });
  await assert.rejects(
    () => store.save('clinical/file.pdf', Buffer.from('%PDF-'), { contentType: 'application/pdf' }),
    (error) => error.code === 'SUPABASE_STORAGE_ERROR' && !error.message.includes(secret) && !error.message.includes('provider leaked')
  );
});

test('staging falla cerrado si falta una variable de Supabase', () => {
  assert.throws(
    () => createClinicalAttachmentStore({
      environment: { APP_ENV: 'staging', SUPABASE_URL: 'https://example.supabase.co' },
      firebaseBucket: {}
    }),
    /SUPABASE_SECRET_KEY, SUPABASE_STORAGE_BUCKET/
  );
});
