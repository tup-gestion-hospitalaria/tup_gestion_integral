import { randomUUID } from 'node:crypto';

export class ClinicalRecordStore {
  constructor() { this.records = new Map(); }
  createId() { return randomUUID(); }
  key(patientId) {
    if (!this.records.has(patientId)) this.records.set(patientId, new Map());
    return this.records.get(patientId);
  }
  async create(patientId, record) { this.key(patientId).set(record.id, structuredClone(record)); return structuredClone(record); }
  async findById(patientId, id) { const value = this.key(patientId).get(id); return value ? structuredClone(value) : null; }
  async list(patientId) { return [...this.key(patientId).values()].map((value) => structuredClone(value)); }
  async addAttachment(patientId, recordId, attachment) {
    const record = await this.findById(patientId, recordId);
    if (!record) return null;
    record.attachments = [...record.attachments, attachment];
    this.key(patientId).set(recordId, record);
    return structuredClone(record);
  }
}
