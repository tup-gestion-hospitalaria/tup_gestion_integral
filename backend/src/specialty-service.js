import { randomUUID } from 'node:crypto';

import { DEFAULT_SPECIALTIES } from './default-specialties.js';
import {
  createAuditFields,
  normalizeStoredSpecialty,
  specialtyNameKey,
  validateSpecialtyCreate,
  validateSpecialtyPatch,
  validateSpecialtyReplace
} from './specialty-schema.js';
import { FirestoreSpecialtyStoreError } from './firestore-specialty-store.js';
import { SpecialtyStoreError } from './specialty-store.js';

export class SpecialtyServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class SpecialtyService {
  constructor(store) {
    this.store = store;
  }

  async listByInstitution(institutionId, { active } = {}) {
    const specialties = (await this.store.listAll())
      .filter((item) => item.institutionId === institutionId)
      .map((item) => normalizeStoredSpecialty(item))
      .filter(Boolean);

    if (active === undefined) {
      return specialties;
    }

    return specialties.filter((item) => item.active === active);
  }

  async getById(id, institutionId) {
    const specialty = normalizeStoredSpecialty(await this.store.findById(id));
    if (!specialty || specialty.institutionId !== institutionId) {
      return null;
    }

    return specialty;
  }

  async findDuplicateName(institutionId, name, excludeId = null) {
    const key = specialtyNameKey(name);
    const specialties = await this.store.listAll();
    return specialties.find(
      (item) =>
        item.id !== excludeId &&
        item.institutionId === institutionId &&
        specialtyNameKey(item.name) === key
    );
  }

  async ensureDefaultSpecialties(institutionId, actorId = 'system') {
    const existing = await this.store.listAll();
    const existingKeys = new Set(
      existing
        .filter((item) => item.institutionId === institutionId)
        .map((item) => specialtyNameKey(item.name))
    );

    let inserted = 0;
    const audit = createAuditFields(actorId);

    for (const entry of DEFAULT_SPECIALTIES) {
      const key = specialtyNameKey(entry.name);
      if (existingKeys.has(key)) {
        continue;
      }

      const id = randomUUID();
      await this.store.insert(id, {
        name: entry.name,
        category: entry.category,
        institutionId,
        active: true,
        ...audit
      });
      existingKeys.add(key);
      inserted += 1;
    }

    return { inserted };
  }

  handleStoreError(error) {
    if (
      error instanceof SpecialtyStoreError ||
      error instanceof FirestoreSpecialtyStoreError
    ) {
      throw new SpecialtyServiceError(409, error.message, error.code);
    }
    throw error;
  }

  async create(institutionId, businessData, actorId) {
    const validation = validateSpecialtyCreate(businessData);
    if (!validation.ok) {
      throw new SpecialtyServiceError(400, validation.message, 'INVALID_SPECIALTY');
    }

    const duplicate = await this.findDuplicateName(institutionId, validation.value.name);
    if (duplicate) {
      throw new SpecialtyServiceError(
        409,
        'Ya existe una especialidad con ese nombre en la institución.',
        'DUPLICATE_SPECIALTY_NAME'
      );
    }

    const id = randomUUID();
    const audit = createAuditFields(actorId);

    try {
      const specialty = await this.store.insert(id, {
        ...validation.value,
        institutionId,
        ...audit
      });
      return normalizeStoredSpecialty(specialty);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async replace(id, institutionId, businessData, actorId) {
    const existing = await this.getById(id, institutionId);
    if (!existing) {
      return null;
    }

    const validation = validateSpecialtyReplace(businessData);
    if (!validation.ok) {
      throw new SpecialtyServiceError(400, validation.message, 'INVALID_SPECIALTY');
    }

    try {
      const specialty = await this.store.save(id, {
        ...validation.value,
        institutionId,
        createdAt: existing.createdAt,
        createdBy: existing.createdBy,
        updatedAt: new Date().toISOString(),
        updatedBy: actorId
      });
      return normalizeStoredSpecialty(specialty);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async patch(id, institutionId, patchData, actorId) {
    const existing = await this.getById(id, institutionId);
    if (!existing) {
      return null;
    }

    const validation = validateSpecialtyPatch(patchData);
    if (!validation.ok) {
      throw new SpecialtyServiceError(400, validation.message, 'INVALID_SPECIALTY');
    }

    try {
      const specialty = await this.store.save(id, {
        ...existing,
        ...validation.value,
        updatedAt: new Date().toISOString(),
        updatedBy: actorId
      });
      return normalizeStoredSpecialty(specialty);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async deactivate(id, institutionId, actorId) {
    return this.patch(id, institutionId, { active: false }, actorId);
  }
}