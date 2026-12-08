import {
  normalizeStoredInstitution,
  validateInstitutionPatch
} from './institution-schema.js';

export class InstitutionServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class InstitutionService {
  constructor(store) {
    this.store = store;
  }

  async getById(id) {
    return normalizeStoredInstitution(await this.store.findById(id));
  }

  async patch(id, patchData, actorId) {
    const existing = normalizeStoredInstitution(await this.store.findById(id));
    if (!existing) return null;

    const validation = validateInstitutionPatch(patchData);
    if (!validation.ok) {
      throw new InstitutionServiceError(400, validation.message, 'INVALID_INSTITUTION');
    }

    const updated = await this.store.save(id, {
      ...existing,
      ...validation.value,
      updatedAt: new Date().toISOString(),
      updatedBy: actorId
    });
    return normalizeStoredInstitution(updated);
  }
}
