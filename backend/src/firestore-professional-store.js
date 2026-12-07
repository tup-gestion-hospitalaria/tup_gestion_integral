import { professionalLicenseIndexId } from './professional-schema.js';

export class FirestoreProfessionalStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export class FirestoreProfessionalStore {
  constructor(db) {
    this.db = db;
    this.collection = db.collection('professionals');
    this.licenseIndex = db.collection('professionalLicenses');
    this.userIndex = db.collection('professionalUsers');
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
    const licenseRef = this.licenseIndex.doc(
      professionalLicenseIndexId(data.institutionId, data.licenseNumber)
    );
    const userRef = data.userId ? this.userIndex.doc(data.userId) : null;

    await this.db.runTransaction(async (transaction) => {
      const licenseSnapshot = await transaction.get(licenseRef);
      if (licenseSnapshot.exists) {
        throw new FirestoreProfessionalStoreError(
          'Ya existe un profesional con esa matrícula en la institución.',
          'DUPLICATE_LICENSE'
        );
      }

      if (userRef) {
        const userSnapshot = await transaction.get(userRef);
        if (userSnapshot.exists) {
          throw new FirestoreProfessionalStoreError(
            'Ese usuario ya está vinculado a otro profesional.',
            'DUPLICATE_USER_LINK'
          );
        }
      }

      transaction.set(licenseRef, { professionalId: id });
      if (userRef) {
        transaction.set(userRef, { professionalId: id });
      }
      transaction.set(reference, data);
    });

    return { id, ...data };
  }

  async save(id, data) {
    const reference = this.collection.doc(id);
    const existingDoc = await reference.get();
    if (!existingDoc.exists) {
      return null;
    }

    const existing = existingDoc.data();
    const previousLicenseRef = this.licenseIndex.doc(
      professionalLicenseIndexId(existing.institutionId, existing.licenseNumber)
    );
    const nextLicenseRef = this.licenseIndex.doc(
      professionalLicenseIndexId(data.institutionId, data.licenseNumber)
    );
    const previousUserRef = existing.userId ? this.userIndex.doc(existing.userId) : null;
    const nextUserRef = data.userId ? this.userIndex.doc(data.userId) : null;

    await this.db.runTransaction(async (transaction) => {
      if (previousLicenseRef.path !== nextLicenseRef.path) {
        const licenseSnapshot = await transaction.get(nextLicenseRef);
        if (licenseSnapshot.exists) {
          throw new FirestoreProfessionalStoreError(
            'Ya existe un profesional con esa matrícula en la institución.',
            'DUPLICATE_LICENSE'
          );
        }
        transaction.delete(previousLicenseRef);
        transaction.set(nextLicenseRef, { professionalId: id });
      }

      if (previousUserRef?.path !== nextUserRef?.path) {
        if (nextUserRef) {
          const userSnapshot = await transaction.get(nextUserRef);
          if (userSnapshot.exists) {
            throw new FirestoreProfessionalStoreError(
              'Ese usuario ya está vinculado a otro profesional.',
              'DUPLICATE_USER_LINK'
            );
          }
        }

        if (previousUserRef) {
          transaction.delete(previousUserRef);
        }

        if (nextUserRef) {
          transaction.set(nextUserRef, { professionalId: id });
        }
      }

      transaction.set(reference, data);
    });

    return { id, ...data };
  }
}