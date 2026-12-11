import { randomUUID } from 'node:crypto';

export class FirestoreClinicalRecordStore {
  constructor(db) { this.db = db; }
  createId() { return randomUUID(); }
  collection(patientId) { return this.db.collection('patients').doc(patientId).collection('clinicalRecords'); }
  async create(patientId, record) {
    const ref = this.collection(patientId).doc(record.id);
    await this.db.runTransaction(async (transaction) => {
      if (record.correctsRecordId) {
        const corrected = await transaction.get(this.collection(patientId).doc(record.correctsRecordId));
        if (!corrected.exists) { const error = new Error('Registro clínico a corregir no encontrado.'); error.code = 'CORRECTION_NOT_FOUND'; throw error; }
      }
      transaction.create(ref, record);
    });
    return record;
  }
  async findById(patientId, id) { const doc = await this.collection(patientId).doc(id).get(); return doc.exists ? { id: doc.id, ...doc.data() } : null; }
  async list(patientId) { const snap = await this.collection(patientId).orderBy('createdAt', 'desc').get(); return snap.docs.map((d) => ({ id: d.id, ...d.data() })); }
  async addAttachment(patientId, recordId, attachment) {
    const ref = this.collection(patientId).doc(recordId);
    let result = null;
    await this.db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists) return;
      const current = { id: snap.id, ...snap.data() };
      result = { ...current, attachments: [...(current.attachments ?? []), attachment] };
      const { id: _id, ...data } = result;
      transaction.update(ref, { attachments: data.attachments });
    });
    return result;
  }
}
