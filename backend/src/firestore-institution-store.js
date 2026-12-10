import { FieldValue } from 'firebase-admin/firestore';

function serializeTimestamp(value) {
  return typeof value?.toDate === 'function' ? value.toDate().toISOString() : value;
}

function toInstitution(id, data) {
  return {
    id,
    ...data,
    createdAt: serializeTimestamp(data.createdAt),
    updatedAt: serializeTimestamp(data.updatedAt)
  };
}

export class FirestoreInstitutionStore {
  constructor(db) {
    this.collection = db.collection('institutions');
  }

  async listAll() {
    const snapshot = await this.collection.get();
    return snapshot.docs.map((doc) => toInstitution(doc.id, doc.data()));
  }

  async findById(id) {
    const doc = await this.collection.doc(id).get();
    return doc.exists ? toInstitution(doc.id, doc.data()) : null;
  }

  async insert(id, data) {
    await this.collection.doc(id).set(data);
    const created = await this.collection.doc(id).get();
    return toInstitution(id, created.data());
  }

  async save(id, data) {
    const reference = this.collection.doc(id);
    const existing = await reference.get();
    if (!existing.exists) {
      return null;
    }

    await reference.set(data);
    const updated = await reference.get();
    return toInstitution(id, updated.data());
  }
}

export { FieldValue };