function serializeTimestamp(value) {
  return typeof value?.toDate === 'function' ? value.toDate().toISOString() : value;
}

function toCenter(id, data) {
  return {
    id,
    ...data,
    createdAt: serializeTimestamp(data.createdAt),
    updatedAt: serializeTimestamp(data.updatedAt)
  };
}

export class FirestoreCenterStore {
  constructor(db) {
    this.collection = db.collection('centers');
  }

  async listAll() {
    const snapshot = await this.collection.get();
    return snapshot.docs.map((document) => toCenter(document.id, document.data()));
  }

  async findById(id) {
    const document = await this.collection.doc(id).get();
    return document.exists ? toCenter(document.id, document.data()) : null;
  }

  async insert(id, data) {
    await this.collection.doc(id).set(data);
    const created = await this.collection.doc(id).get();
    return toCenter(id, created.data());
  }

  async save(id, data) {
    const reference = this.collection.doc(id);
    const existing = await reference.get();
    if (!existing.exists) {
      return null;
    }

    await reference.set(data);
    const updated = await reference.get();
    return toCenter(id, updated.data());
  }
}
