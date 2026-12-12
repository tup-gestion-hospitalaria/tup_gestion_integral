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
  async list(patientId, { limit, cursor, institutionId }) {
    let query = this.collection(patientId)
      .where('institutionId', '==', institutionId)
      .orderBy('createdAt', 'desc')
      .limit(limit);
    if (cursor) {
      const cursorRef = this.collection(patientId).doc(cursor);
      const cursorSnap = await cursorRef.get();
      if (!cursorSnap.exists || cursorSnap.data().institutionId !== institutionId) {
        const error = new Error('Cursor de paginación no válido.');
        error.code = 'INVALID_CURSOR';
        throw error;
      }
      query = query.startAfter(cursorSnap);
    }
    const snap = await query.get();
    const items = await Promise.all(
      snap.docs.map((doc) => this.hydrate(doc.ref, { id: doc.id, ...doc.data() }))
    );
    return {
      items,
      nextCursor: snap.docs.length === limit ? snap.docs.at(-1).id : null
    };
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
