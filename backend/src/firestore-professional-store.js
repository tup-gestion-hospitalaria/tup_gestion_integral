import {
  professionalCuilIndexId,
  professionalDocumentIndexId,
  professionalLicenseIndexId
} from './professional-schema.js';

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
    this.documentIndex = db.collection('professionalDocuments');
    this.cuilIndex = db.collection('professionalCuils');
    this.userIndex = db.collection('professionalUsers');
    this.appointments = db.collection('appointments');
  }

  async listAll() {
    const snapshot = await this.collection.get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  async findById(id) {
    const doc = await this.collection.doc(id).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  }

  async findByUserId(userId) {
    if (!userId) {
      return null;
    }
    const link = await this.userIndex.doc(userId).get();
    if (!link.exists) {
      return null;
    }
    const { professionalId } = link.data();
    return professionalId ? this.findById(professionalId) : null;
  }

  async insert(id, data) {
    const reference = this.collection.doc(id);
    const licenseRef = this.licenseIndex.doc(
      professionalLicenseIndexId(data.institutionId, data.licenseNumber)
    );
    const documentRef = this.documentIndex.doc(
      professionalDocumentIndexId(data.institutionId, data.documentType, data.documentNumber)
    );
    const cuilRef = this.cuilIndex.doc(professionalCuilIndexId(data.institutionId, data.cuil));
    const userRef = data.userId ? this.userIndex.doc(data.userId) : null;

    await this.db.runTransaction(async (transaction) => {
      const licenseSnapshot = await transaction.get(licenseRef);
      if (licenseSnapshot.exists) {
        throw new FirestoreProfessionalStoreError(
          'Ya existe un profesional con esa matrícula en la institución.',
          'DUPLICATE_LICENSE'
        );
      }

      const documentSnapshot = await transaction.get(documentRef);
      if (documentSnapshot.exists) {
        throw new FirestoreProfessionalStoreError(
          'Ya existe un profesional con ese documento en la institución.',
          'DUPLICATE_DOCUMENT'
        );
      }

      const cuilSnapshot = await transaction.get(cuilRef);
      if (cuilSnapshot.exists) {
        throw new FirestoreProfessionalStoreError(
          'Ya existe un profesional con ese CUIL/CUIT en la institución.',
          'DUPLICATE_CUIL'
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
      transaction.set(documentRef, { professionalId: id });
      transaction.set(cuilRef, { professionalId: id });
      if (userRef) {
        transaction.set(userRef, { professionalId: id });
      }
      transaction.set(reference, data);
    });

    return { id, ...data };
  }

  async save(id, data, options = {}) {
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
    const previousDocumentRef =
      existing.documentType && existing.documentNumber
        ? this.documentIndex.doc(
            professionalDocumentIndexId(
              existing.institutionId,
              existing.documentType,
              existing.documentNumber
            )
          )
        : null;
    const nextDocumentRef = this.documentIndex.doc(
      professionalDocumentIndexId(data.institutionId, data.documentType, data.documentNumber)
    );
    const previousCuilRef = existing.cuil
      ? this.cuilIndex.doc(professionalCuilIndexId(existing.institutionId, existing.cuil))
      : null;
    const nextCuilRef = this.cuilIndex.doc(
      professionalCuilIndexId(data.institutionId, data.cuil)
    );
    const previousUserRef = existing.userId ? this.userIndex.doc(existing.userId) : null;
    const nextUserRef = data.userId ? this.userIndex.doc(data.userId) : null;

    await this.db.runTransaction(async (transaction) => {
      const currentDocument = await transaction.get(reference);
      if (!currentDocument.exists) {
        return;
      }
      const appointmentSnapshot = options.onBeforeSave
        ? await transaction.get(
            this.appointments
              .where('institutionId', '==', data.institutionId)
              .where('professionalId', '==', id)
          )
        : null;
      await options.onBeforeSave?.({
        appointments: appointmentSnapshot
          ? appointmentSnapshot.docs.map((document) => ({ id: document.id, ...document.data() }))
          : null
      });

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

      if (!previousDocumentRef || previousDocumentRef.path !== nextDocumentRef.path) {
        const documentSnapshot = await transaction.get(nextDocumentRef);
        if (documentSnapshot.exists) {
          throw new FirestoreProfessionalStoreError(
            'Ya existe un profesional con ese documento en la institución.',
            'DUPLICATE_DOCUMENT'
          );
        }
        if (previousDocumentRef) {
          transaction.delete(previousDocumentRef);
        }
        transaction.set(nextDocumentRef, { professionalId: id });
      }

      if (!previousCuilRef || previousCuilRef.path !== nextCuilRef.path) {
        const cuilSnapshot = await transaction.get(nextCuilRef);
        if (cuilSnapshot.exists) {
          throw new FirestoreProfessionalStoreError(
            'Ya existe un profesional con ese CUIL/CUIT en la institución.',
            'DUPLICATE_CUIL'
          );
        }
        if (previousCuilRef) {
          transaction.delete(previousCuilRef);
        }
        transaction.set(nextCuilRef, { professionalId: id });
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
