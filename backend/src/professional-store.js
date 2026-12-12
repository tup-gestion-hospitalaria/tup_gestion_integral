import {
  professionalCuilIndexId,
  professionalDocumentIndexId,
  professionalLicenseIndexId
} from './professional-schema.js';

export class ProfessionalStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export class ProfessionalStore {
  constructor(initialProfessionals = []) {
    this.professionals = structuredClone(initialProfessionals);
    this.licenseIndex = new Map();
    this.documentIndex = new Map();
    this.cuilIndex = new Map();
    this.userIndex = new Map();

    for (const professional of this.professionals) {
      this.registerIndexes(professional.id, professional);
    }
  }

  registerIndexes(professionalId, professional) {
    const licenseKey = professionalLicenseIndexId(
      professional.institutionId,
      professional.licenseNumber
    );
    this.licenseIndex.set(licenseKey, professionalId);

    if (professional.documentType && professional.documentNumber) {
      const documentKey = professionalDocumentIndexId(
        professional.institutionId,
        professional.documentType,
        professional.documentNumber
      );
      this.documentIndex.set(documentKey, professionalId);
    }

    if (professional.cuil) {
      const cuilKey = professionalCuilIndexId(professional.institutionId, professional.cuil);
      this.cuilIndex.set(cuilKey, professionalId);
    }

    if (professional.userId) {
      this.userIndex.set(professional.userId, professionalId);
    }
  }

  assertLicenseUnique(institutionId, licenseNumber, professionalId = null) {
    const key = professionalLicenseIndexId(institutionId, licenseNumber);
    const owner = this.licenseIndex.get(key);
    if (owner && owner !== professionalId) {
      throw new ProfessionalStoreError(
        'Ya existe un profesional con esa matrícula en la institución.',
        'DUPLICATE_LICENSE'
      );
    }
  }

  assertDocumentUnique(institutionId, documentType, documentNumber, professionalId = null) {
    const key = professionalDocumentIndexId(institutionId, documentType, documentNumber);
    const owner = this.documentIndex.get(key);
    if (owner && owner !== professionalId) {
      throw new ProfessionalStoreError(
        'Ya existe un profesional con ese documento en la institución.',
        'DUPLICATE_DOCUMENT'
      );
    }
  }

  assertCuilUnique(institutionId, cuil, professionalId = null) {
    const key = professionalCuilIndexId(institutionId, cuil);
    const owner = this.cuilIndex.get(key);
    if (owner && owner !== professionalId) {
      throw new ProfessionalStoreError(
        'Ya existe un profesional con ese CUIL/CUIT en la institución.',
        'DUPLICATE_CUIL'
      );
    }
  }

  assertUserUnique(userId, professionalId = null) {
    if (!userId) {
      return;
    }

    const owner = this.userIndex.get(userId);
    if (owner && owner !== professionalId) {
      throw new ProfessionalStoreError(
        'Ese usuario ya está vinculado a otro profesional.',
        'DUPLICATE_USER_LINK'
      );
    }
  }

  syncIndexes(professionalId, previous, next) {
    const previousLicenseKey = professionalLicenseIndexId(
      previous.institutionId,
      previous.licenseNumber
    );
    const nextLicenseKey = professionalLicenseIndexId(next.institutionId, next.licenseNumber);

    if (this.licenseIndex.get(previousLicenseKey) === professionalId) {
      this.licenseIndex.delete(previousLicenseKey);
    }
    this.licenseIndex.set(nextLicenseKey, professionalId);

    const previousDocumentKey =
      previous.documentType && previous.documentNumber
        ? professionalDocumentIndexId(
            previous.institutionId,
            previous.documentType,
            previous.documentNumber
          )
        : null;
    const nextDocumentKey = professionalDocumentIndexId(
      next.institutionId,
      next.documentType,
      next.documentNumber
    );

    if (previousDocumentKey && this.documentIndex.get(previousDocumentKey) === professionalId) {
      this.documentIndex.delete(previousDocumentKey);
    }
    this.documentIndex.set(nextDocumentKey, professionalId);

    const previousCuilKey = previous.cuil
      ? professionalCuilIndexId(previous.institutionId, previous.cuil)
      : null;
    const nextCuilKey = professionalCuilIndexId(next.institutionId, next.cuil);

    if (previousCuilKey && this.cuilIndex.get(previousCuilKey) === professionalId) {
      this.cuilIndex.delete(previousCuilKey);
    }
    this.cuilIndex.set(nextCuilKey, professionalId);

    if (previous.userId && this.userIndex.get(previous.userId) === professionalId) {
      this.userIndex.delete(previous.userId);
    }

    if (next.userId) {
      this.userIndex.set(next.userId, professionalId);
    }
  }

  assertIdentityUnique(institutionId, data, professionalId = null) {
    this.assertLicenseUnique(institutionId, data.licenseNumber, professionalId);
    this.assertDocumentUnique(
      institutionId,
      data.documentType,
      data.documentNumber,
      professionalId
    );
    this.assertCuilUnique(institutionId, data.cuil, professionalId);
    this.assertUserUnique(data.userId, professionalId);
  }

  async listAll() {
    return structuredClone(this.professionals);
  }

  async findById(id) {
    const professional = this.professionals.find((item) => item.id === id);
    return professional ? structuredClone(professional) : null;
  }

  async findByUserId(userId) {
    if (!userId) {
      return null;
    }
    const professionalId = this.userIndex.get(userId);
    if (!professionalId) {
      return null;
    }
    return this.findById(professionalId);
  }

  async insert(id, data) {
    this.assertIdentityUnique(data.institutionId, data);

    const professional = { id, ...data };
    this.professionals.push(professional);
    this.syncIndexes(id, { institutionId: '', licenseNumber: '', userId: null }, data);
    return structuredClone(professional);
  }

  async save(id, data, options = {}) {
    const index = this.professionals.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }

    const previous = this.professionals[index];
    await options.onBeforeSave?.({ appointments: null });
    this.assertIdentityUnique(data.institutionId, data, id);

    const professional = { id, ...data };
    this.professionals[index] = professional;
    this.syncIndexes(id, previous, data);
    return structuredClone(professional);
  }
}
