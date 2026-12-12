import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const CLINICAL_ATTACHMENT_TYPES = new Map([
  ['application/pdf', { extension: 'pdf', signatures: [[0x25, 0x50, 0x44, 0x46]] }],
  ['image/jpeg', { extension: 'jpg', signatures: [[0xff, 0xd8, 0xff]] }],
  ['image/png', { extension: 'png', signatures: [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]] }]
]);

export function validateClinicalAttachment({ buffer, contentType, fileName, maxBytes }) {
  const definition = CLINICAL_ATTACHMENT_TYPES.get(contentType);
  if (!definition) return { ok: false, status: 415, code: 'UNSUPPORTED_FILE_TYPE', message: 'Solo se permiten archivos PDF, JPG y PNG.' };
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return { ok: false, status: 400, code: 'EMPTY_FILE', message: 'El archivo está vacío.' };
  if (buffer.length > maxBytes) return { ok: false, status: 413, code: 'FILE_TOO_LARGE', message: 'El archivo supera el tamaño máximo permitido.' };
  const extension = String(fileName ?? '').split('.').pop()?.toLowerCase();
  if (!extension || ![definition.extension, ...(definition.extension === 'jpg' ? ['jpeg'] : [])].includes(extension)) return { ok: false, status: 400, code: 'FILE_EXTENSION_MISMATCH', message: 'La extensión no coincide con el tipo declarado.' };
  const signatureMatches = definition.signatures.some((signature) => signature.every((byte, index) => buffer[index] === byte));
  if (!signatureMatches) return { ok: false, status: 400, code: 'FILE_SIGNATURE_MISMATCH', message: 'El contenido del archivo no coincide con su tipo.' };
  return { ok: true };
}

export class ClinicalAttachmentStore {
  constructor() { this.files = new Map(); }
  createId() { return randomUUID(); }
  path({ institutionId, patientId, recordId, attachmentId, extension }) { return `clinical/${institutionId}/${patientId}/${recordId}/${attachmentId}.${extension}`; }
  async save(path, buffer, metadata) { this.files.set(path, { buffer: Buffer.from(buffer), metadata }); }
  async read(path) { const file = this.files.get(path); return file ? { buffer: Buffer.from(file.buffer), metadata: file.metadata } : null; }
  async delete(path) { this.files.delete(path); }
}

export class FirebaseClinicalAttachmentStore extends ClinicalAttachmentStore {
  constructor(bucket) { super(); this.bucket = bucket; }
  async save(path, buffer, metadata) { await this.bucket.file(path).save(buffer, { resumable: false, metadata: { contentType: metadata.contentType, metadata } }); }
  async read(path) { const file = this.bucket.file(path); const [exists] = await file.exists(); if (!exists) return null; const [metadata] = await file.getMetadata(); const [buffer] = await file.download(); return { buffer, metadata: { ...metadata.metadata, contentType: metadata.contentType } }; }
  async delete(path) { await this.bucket.file(path).delete({ ignoreNotFound: true }); }
}

function storageError(operation) {
  const error = new Error(`Supabase Storage no pudo ${operation} el adjunto clínico.`);
  error.code = 'SUPABASE_STORAGE_ERROR';
  return error;
}

function isNotFound(error) {
  return Number(error?.statusCode ?? error?.status) === 404 || error?.error === 'not_found';
}

export class SupabaseClinicalAttachmentStore extends ClinicalAttachmentStore {
  constructor({ url, secretKey, bucket, client }) {
    super();
    let parsedUrl;
    try { parsedUrl = new URL(url); } catch { throw new Error('SUPABASE_URL no es una URL válida.'); }
    if (parsedUrl.protocol !== 'https:') throw new Error('SUPABASE_URL debe usar HTTPS.');
    if (!secretKey?.trim()) throw new Error('SUPABASE_SECRET_KEY es obligatoria en staging.');
    if (!bucket?.trim()) throw new Error('SUPABASE_STORAGE_BUCKET es obligatorio en staging.');
    this.bucket = bucket.trim();
    this.client = client ?? createClient(parsedUrl.toString(), secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }

  objects() { return this.client.storage.from(this.bucket); }

  async save(path, buffer, metadata) {
    const { error } = await this.objects().upload(path, buffer, {
      contentType: metadata.contentType,
      cacheControl: '0',
      upsert: false
    });
    if (error) throw storageError('guardar');
  }

  async read(path) {
    const { data, error } = await this.objects().download(path);
    if (error) {
      if (isNotFound(error)) return null;
      throw storageError('leer');
    }
    return { buffer: Buffer.from(await data.arrayBuffer()), metadata: { contentType: data.type } };
  }

  async delete(path) {
    const { error } = await this.objects().remove([path]);
    if (error && !isNotFound(error)) throw storageError('eliminar');
  }
}
