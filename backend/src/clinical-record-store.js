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
  async list(patientId) { return [...this.key(patientId).values()].map((value) => this.withAttachments(patientId, value)); }
  async addAttachment(patientId, recordId, attachment) {
    const record = this.key(patientId).get(recordId);
    if (!record) return null;
    const key = this.attachmentKey(patientId, recordId);
    const current = this.attachments.get(key) ?? [];
    this.attachments.set(key, [...current, structuredClone(attachment)]);
    return this.withAttachments(patientId, record);
  }
}
