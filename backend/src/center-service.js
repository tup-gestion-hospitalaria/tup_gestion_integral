import { randomUUID } from 'node:crypto';

import {
  parseCenterListQuery,
  validateCenterCreate,
  validateCenterPatch
} from './center-schema.js';

export class CenterServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class CenterService {
  constructor(store) {
    this.store = store;
  }

  async list(institutionId, query) {
    const parsed = parseCenterListQuery(query);
    if (!parsed.ok) {
      throw new CenterServiceError(400, parsed.message, 'INVALID_QUERY');
    }

    const normalizedQuery = parsed.value;
    return (await this.store.listAll())
      .filter((center) => center.institutionId === institutionId)
      .filter((center) =>
        normalizedQuery.active === undefined ? true : center.active === normalizedQuery.active
      )
      .filter((center) => {
        if (!normalizedQuery.q) return true;
        return [center.name, center.address, center.city, ...(center.services ?? [])]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery.q);
      })
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async getById(id, institutionId) {
    const center = await this.store.findById(id);
    if (!center || center.institutionId !== institutionId) {
      return null;
    }
    return center;
  }

  async create(institutionId, data, actorId) {
    const validation = validateCenterCreate(data);
    if (!validation.ok) {
      throw new CenterServiceError(400, validation.message, 'INVALID_CENTER');
    }

    const now = new Date().toISOString();
    return this.store.insert(randomUUID(), {
      ...validation.value,
      institutionId,
      createdAt: now,
      createdBy: actorId,
      updatedAt: now,
      updatedBy: actorId
    });
  }

  async patch(id, institutionId, data, actorId) {
    const existing = await this.getById(id, institutionId);
    if (!existing) {
      return null;
    }

    const validation = validateCenterPatch(data);
    if (!validation.ok) {
      throw new CenterServiceError(400, validation.message, 'INVALID_CENTER');
    }

    return this.store.save(id, {
      ...existing,
      ...validation.value,
      institutionId,
      updatedAt: new Date().toISOString(),
      updatedBy: actorId
    });
  }

  async deactivate(id, institutionId, actorId) {
    return this.patch(id, institutionId, { active: false }, actorId);
  }
}
