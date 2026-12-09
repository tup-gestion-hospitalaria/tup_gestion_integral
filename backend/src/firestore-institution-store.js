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

  async findById(id) {
    const doc = await this.collection.doc(id).get();
    return doc.exists ? toInstitution(doc.id, doc.data()) : null;
  }

  async save(id, data) {
    const reference = this.collection.doc(id);
    const existing = await reference.get();
    if (!existing.exists) {
      return null;
    }

    const { id: _id, ...documentData } = data;
    await reference.set(documentData);
    const updated = await reference.get();
    return toInstitution(id, updated.data());
  }
}
