import { randomUUID } from 'node:crypto';

import {
  createAuditFields,
  normalizeStoredInstitution,
  validateInstitutionCreate,
  validateInstitutionPatch
} from './institution-schema.js';
import { allSlotsFitWithinOpeningHours } from './schedule-utils.js';

export class InstitutionServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class InstitutionService {
  constructor(store, options = {}) {
    this.store = store;
    this.listProfessionalAvailability =
      options.listProfessionalAvailability ?? (async () => []);
    this.onInstitutionCreated = options.onInstitutionCreated ?? null;
  }

  async listAll() {
    const institutions = await this.store.listAll();
    return institutions
      .map((item) => normalizeStoredInstitution(item))
      .filter(Boolean);
  }

  async getById(id) {
    const institution = normalizeStoredInstitution(await this.store.findById(id));
    return institution ?? null;
  }

  async create(businessData, actorId) {
    const validation = validateInstitutionCreate(businessData);
    if (!validation.ok) {
      throw new InstitutionServiceError(400, validation.message, 'INVALID_INSTITUTION');
    }

    const id = randomUUID();
    const audit = createAuditFields(actorId);
    const institution = await this.store.insert(id, {
      ...validation.value,
      ...audit
    });

    if (this.onInstitutionCreated) {
      await this.onInstitutionCreated(id, actorId);
    }

    return normalizeStoredInstitution(institution);
  }

  async patch(id, patchData, actorId, { assertOpeningStillFitsProfessionals = true } = {}) {
    const existing = normalizeStoredInstitution(await this.store.findById(id));
    if (!existing) {
      return null;
    }

    const validation = validateInstitutionPatch(patchData);
    if (!validation.ok) {
      throw new InstitutionServiceError(400, validation.message, 'INVALID_INSTITUTION');
    }

    const nextOpening =
      validation.value.openingHours !== undefined
        ? validation.value.openingHours
        : existing.openingHours;

    if (assertOpeningStillFitsProfessionals && validation.value.openingHours !== undefined) {
      const professionals = await this.listProfessionalAvailability(id);
      const stillFits = professionals.every((professional) =>
        allSlotsFitWithinOpeningHours(professional.availability ?? [], nextOpening)
      );

      if (!stillFits) {
        throw new InstitutionServiceError(
          409,
          'El nuevo horario de apertura dejaría franjas de profesionales fuera del horario permitido.',
          'OPENING_HOURS_CONFLICT'
        );
      }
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