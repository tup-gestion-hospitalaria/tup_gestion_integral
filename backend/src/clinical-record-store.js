import { randomUUID } from 'node:crypto';

export class ClinicalRecordStore {
  constructor() { this.records = new Map(); this.attachments = new Map(); }
  createId() { return randomUUID(); }
  key(patientId) {
    if (!this.records.has(patientId)) this.records.set(patientId, new Map());
    return this.records.get(patientId);
  }
  async create(patientId, record) {
    if (record.correctsRecordId) {
      const corrected = this.key(patientId).get(record.correctsRecordId);
      if (!corrected || corrected.institutionId !== record.institutionId) {
        const error = new Error('Registro clínico a corregir no encontrado.');
        error.code = 'CORRECTION_NOT_FOUND';
        throw error;
      }
    }
    this.key(patientId).set(record.id, structuredClone(record));
    return structuredClone(record);
  }
  attachmentKey(patientId, recordId) { return `${patientId}/${recordId}`; }
  withAttachments(patientId, record) {
    if (!record) return null;
    return { ...structuredClone(record), attachments: structuredClone(this.attachments.get(this.attachmentKey(patientId, record.id)) ?? []) };
  }
  async findById(patientId, id) { return this.withAttachments(patientId, this.key(patientId).get(id)); }
  async list(patientId, { limit, cursor, institutionId }) {
    const records = [...this.key(patientId).values()]
      .filter((item) => item.institutionId === institutionId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    let start = 0;
    if (cursor) {
      const cursorIndex = records.findIndex((item) => item.id === cursor);
      if (cursorIndex === -1) {
        const error = new Error('Cursor de paginación no válido.');
        error.code = 'INVALID_CURSOR';
        throw error;
      }
      start = cursorIndex + 1;
    }
    const page = records.slice(start, start + limit);
    const items = page.map((value) => this.withAttachments(patientId, value));
    return {
      items,
      nextCursor: start + limit < records.length ? items.at(-1)?.id ?? null : null
    };
  }
  async addAttachment(patientId, recordId, attachment) {
    const record = this.key(patientId).get(recordId);
    if (!record) return null;
    const key = this.attachmentKey(patientId, recordId);
    const current = this.attachments.get(key) ?? [];
    this.attachments.set(key, [...current, structuredClone(attachment)]);
    return this.withAttachments(patientId, record);
  }
}
