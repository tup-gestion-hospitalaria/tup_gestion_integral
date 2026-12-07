import { professionalLicenseIndexId } from './professional-schema.js';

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
    this.userIndex = new Map();

    for (const professional of this.professionals) {
      const licenseKey = professionalLicenseIndexId(
        professional.institutionId,
        professional.licenseNumber
      );
      this.licenseIndex.set(licenseKey, professional.id);

      if (professional.userId) {
        this.userIndex.set(professional.userId, professional.id);
      }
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

    if (previous.userId && this.userIndex.get(previous.userId) === professionalId) {
      this.userIndex.delete(previous.userId);
    }

    if (next.userId) {
      this.userIndex.set(next.userId, professionalId);
    }
  }

  async listAll() {
    return structuredClone(this.professionals);
  }

  async findById(id) {
    const professional = this.professionals.find((item) => item.id === id);
    return professional ? structuredClone(professional) : null;
  }

  async insert(id, data) {
    this.assertLicenseUnique(data.institutionId, data.licenseNumber);
    this.assertUserUnique(data.userId);

    const professional = { id, ...data };
    this.professionals.push(professional);
    this.syncIndexes(id, { institutionId: '', licenseNumber: '', userId: null }, data);
    return structuredClone(professional);
  }

  async save(id, data) {
    const index = this.professionals.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }

    const previous = this.professionals[index];
    this.assertLicenseUnique(data.institutionId, data.licenseNumber, id);
    this.assertUserUnique(data.userId, id);

    const professional = { id, ...data };
    this.professionals[index] = professional;
    this.syncIndexes(id, previous, data);
    return structuredClone(professional);
  }
}