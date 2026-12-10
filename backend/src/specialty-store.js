import { specialtyNameKey } from './specialty-schema.js';

export class SpecialtyStoreError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export class SpecialtyStore {
  constructor(initialSpecialties = []) {
    this.specialties = structuredClone(initialSpecialties);
    this.nameIndex = new Map();

    for (const specialty of this.specialties) {
      const key = `${specialty.institutionId}__${specialtyNameKey(specialty.name)}`;
      this.nameIndex.set(key, specialty.id);
    }
  }

  assertNameUnique(institutionId, name, specialtyId = null) {
    const key = `${institutionId}__${specialtyNameKey(name)}`;
    const owner = this.nameIndex.get(key);
    if (owner && owner !== specialtyId) {
      throw new SpecialtyStoreError(
        'Ya existe una especialidad con ese nombre en la institución.',
        'DUPLICATE_SPECIALTY_NAME'
      );
    }
  }

  syncNameIndex(specialtyId, institutionId, previousName, nextName) {
    const previousKey = `${institutionId}__${specialtyNameKey(previousName ?? '')}`;
    const nextKey = `${institutionId}__${specialtyNameKey(nextName ?? '')}`;

    if (previousName && this.nameIndex.get(previousKey) === specialtyId) {
      this.nameIndex.delete(previousKey);
    }

    if (nextName) {
      this.nameIndex.set(nextKey, specialtyId);
    }
  }

  async listAll() {
    return structuredClone(this.specialties);
  }

  async findById(id) {
    const specialty = this.specialties.find((item) => item.id === id);
    return specialty ? structuredClone(specialty) : null;
  }

  async insert(id, data) {
    this.assertNameUnique(data.institutionId, data.name);
    const specialty = { id, ...data };
    this.specialties.push(specialty);
    this.syncNameIndex(id, data.institutionId, '', data.name);
    return structuredClone(specialty);
  }

  async save(id, data) {
    const index = this.specialties.findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }

    const existing = this.specialties[index];
    this.assertNameUnique(data.institutionId, data.name, id);
    this.syncNameIndex(id, data.institutionId, existing.name, data.name);

    const specialty = { id, ...data };
    this.specialties[index] = specialty;
    return structuredClone(specialty);
  }
}