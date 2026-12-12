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
        if (!corrected.exists || corrected.data().institutionId !== record.institutionId) { const error = new Error('Registro clínico a corregir no encontrado.'); error.code = 'CORRECTION_NOT_FOUND'; throw error; }
      }
      transaction.create(ref, record);
    });
    return record;
  }
  async hydrate(ref, data) {
    const attachments = await ref.collection('attachments').orderBy('uploadedAt', 'asc').get();
    return { ...data, attachments: attachments.docs.map((doc) => ({ id: doc.id, ...doc.data() })) };
  }
  async findById(patientId, id) {
    const ref = this.collection(patientId).doc(id);
    const doc = await ref.get();
    return doc.exists ? this.hydrate(ref, { id: doc.id, ...doc.data() }) : null;
  }
  async list(patientId) {
    const snap = await this.collection(patientId).orderBy('createdAt', 'desc').get();
    return Promise.all(snap.docs.map((doc) => this.hydrate(doc.ref, { id: doc.id, ...doc.data() })));
  }
  async addAttachment(patientId, recordId, attachment) {
    const ref = this.collection(patientId).doc(recordId);
    await this.db.runTransaction(async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists) return;
      const { id, ...payload } = attachment;
      transaction.create(ref.collection('attachments').doc(id), payload);
    });
    return this.findById(patientId, recordId);
  }
}
