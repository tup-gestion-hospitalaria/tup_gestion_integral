import { specialtyNameKey } from './specialty-schema.js';

export class FirestoreSpecialtyStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function specialtyNameIndexId(institutionId, name) {
  const nameKey = specialtyNameKey(name);
  // Firestore document IDs cannot contain "/" (e.g. "y/o" in specialty names).
  const safeNameKey = encodeURIComponent(nameKey);
  return `${institutionId}__${safeNameKey}`;
}

export class FirestoreSpecialtyStore {
  constructor(db) {
    this.db = db;
    this.collection = db.collection('specialties');
    this.nameIndex = db.collection('specialtyNames');
  }

  async listAll() {
    const snapshot = await this.collection.get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  async findById(id) {
    const doc = await this.collection.doc(id).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  }

  async insert(id, data) {
    const reference = this.collection.doc(id);
    const indexRef = this.nameIndex.doc(specialtyNameIndexId(data.institutionId, data.name));

    await this.db.runTransaction(async (transaction) => {
      const indexSnapshot = await transaction.get(indexRef);
      if (indexSnapshot.exists) {
        throw new FirestoreSpecialtyStoreError(
          'Ya existe una especialidad con ese nombre en la institución.',
          'DUPLICATE_SPECIALTY_NAME'
        );
      }

      transaction.set(indexRef, { specialtyId: id });
      transaction.set(reference, data);
    });

    return { id, ...data };
  }

  async save(id, data) {
    const reference = this.collection.doc(id);
    const existing = await reference.get();
    if (!existing.exists) {
      return null;
    }

    const previous = existing.data();
    const previousIndexRef = this.nameIndex.doc(
      specialtyNameIndexId(previous.institutionId, previous.name)
    );
    const nextIndexRef = this.nameIndex.doc(
      specialtyNameIndexId(data.institutionId, data.name)
    );

    await this.db.runTransaction(async (transaction) => {
      if (previousIndexRef.path !== nextIndexRef.path) {
        const nextIndexSnapshot = await transaction.get(nextIndexRef);
        if (nextIndexSnapshot.exists) {
          throw new FirestoreSpecialtyStoreError(
            'Ya existe una especialidad con ese nombre en la institución.',
            'DUPLICATE_SPECIALTY_NAME'
          );
        }
        transaction.delete(previousIndexRef);
        transaction.set(nextIndexRef, { specialtyId: id });
      }

      transaction.set(reference, data);
    });

    return { id, ...data };
  }
}