import { randomUUID } from 'node:crypto';

import {
  createAuditFields,
  normalizeStoredProfessional,
  parseProfessionalIdentityCheck,
  professionalCuilIndexId,
  professionalDocumentIndexId,
  professionalLicenseIndexId,
  validateAvailabilityAgainstOpening,
  validateProfessionalAvailability,
  validateProfessionalCreate,
  validateProfessionalPatch,
  validateProfessionalReplace
} from './professional-schema.js';
import {
  filterAndPaginateProfessionals,
  parseProfessionalListQuery
} from './professional-query.js';
import { FirestoreProfessionalStoreError } from './firestore-professional-store.js';
import { ProfessionalStoreError } from './professional-store.js';
import { assertIntervalWithinAvailability } from './appointment-schema.js';

export class ProfessionalServiceError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class ProfessionalService {
  constructor(store, options = {}) {
    this.store = store;
    this.getInstitutionOpeningHours =
      options.getInstitutionOpeningHours ?? (async () => []);
    this.resolveSpecialtyIds =
      options.resolveSpecialtyIds ?? (async () => ({ ok: true, value: [] }));
    this.resolveLinkedUser =
      options.resolveLinkedUser ?? (async () => ({ ok: true, value: null }));
    this.listAppointmentsForProfessional =
      options.listAppointmentsForProfessional ?? (async () => []);
  }

  handleStoreError(error) {
    if (
      error instanceof ProfessionalStoreError ||
      error instanceof FirestoreProfessionalStoreError
    ) {
      throw new ProfessionalServiceError(409, error.message, error.code);
    }
    throw error;
  }

  async listRawByInstitution(institutionId) {
    const professionals = await this.store.listAll();
    return professionals
      .filter((item) => item.institutionId === institutionId)
      .map((item) => normalizeStoredProfessional(item));
  }

  async listAvailabilityByInstitution(institutionId) {
    const professionals = await this.listRawByInstitution(institutionId);
    return professionals.map((item) => ({
      id: item.id,
      availability: item.availability ?? []
    }));
  }

  async list(institutionId, query) {
    const parsed = parseProfessionalListQuery(query);
    if (!parsed.ok) {
      throw new ProfessionalServiceError(parsed.status, parsed.message, 'INVALID_QUERY');
    }

    const professionals = await this.listRawByInstitution(institutionId);
    return filterAndPaginateProfessionals(professionals, parsed.value);
  }

  async getById(id, institutionId) {
    const professional = normalizeStoredProfessional(await this.store.findById(id));
    if (!professional || professional.institutionId !== institutionId) {
      return null;
    }

    return professional;
  }

  async getByUserId(userId, institutionId) {
    const professional = await this.store.findByUserId(userId);
    if (!professional || professional.institutionId !== institutionId) {
      return null;
    }
    return normalizeStoredProfessional(professional);
  }

  async findStoredByUserId(userId, institutionId) {
    const professional = await this.store.findByUserId(userId);
    if (!professional || professional.institutionId !== institutionId) {
      return null;
    }
    return professional;
  }

  assertAvailabilityKeepsAppointments(availability, appointments, now = Date.now()) {
    const conflict = appointments.find(
      (appointment) =>
        ['pending', 'confirmed'].includes(appointment.status) &&
        new Date(appointment.startsAt).getTime() > now &&
        !assertIntervalWithinAvailability(appointment, availability).ok
    );

    if (conflict) {
      throw new ProfessionalServiceError(
        409,
        'La disponibilidad dejaría turnos futuros pendientes o confirmados fuera de horario.',
        'APPOINTMENT_AVAILABILITY_CONFLICT'
      );
    }
  }

  async availabilitySaveOptions(id, institutionId, availability) {
    const appointments = await this.listAppointmentsForProfessional(institutionId, id);
    this.assertAvailabilityKeepsAppointments(availability, appointments);
    return {
      onBeforeSave: ({ appointments: freshAppointments }) => {
        if (freshAppointments) {
          this.assertAvailabilityKeepsAppointments(availability, freshAppointments);
        }
      }
    };
  }

  async assertSpecialties(institutionId, specialtyIds) {
    const resolution = await this.resolveSpecialtyIds(institutionId, specialtyIds ?? []);
    if (!resolution.ok) {
      throw new ProfessionalServiceError(400, resolution.message, resolution.code);
    }
    return resolution.value;
  }

  async assertLinkedUser(institutionId, userId) {
    if (!userId) {
      return null;
    }

    const resolution = await this.resolveLinkedUser(institutionId, userId);
    if (!resolution.ok) {
      throw new ProfessionalServiceError(400, resolution.message, resolution.code);
    }

    return resolution.value;
  }

  async assertAvailability(institutionId, availability) {
    const openingHours = await this.getInstitutionOpeningHours(institutionId);
    const schedule = validateAvailabilityAgainstOpening(availability ?? [], openingHours);
    if (!schedule.ok) {
      throw new ProfessionalServiceError(
        400,
        schedule.message,
        schedule.code ?? 'INVALID_AVAILABILITY'
      );
    }

    return schedule.value;
  }

  async create(institutionId, businessData, actorId) {
    const validation = validateProfessionalCreate(businessData);
    if (!validation.ok) {
      throw new ProfessionalServiceError(400, validation.message, 'INVALID_PROFESSIONAL');
    }

    const specialtyIds = await this.assertSpecialties(institutionId, validation.value.specialtyIds);
    await this.assertLinkedUser(institutionId, validation.value.userId);
    const availability = await this.assertAvailability(
      institutionId,
      validation.value.availability
    );

    const id = randomUUID();
    const audit = createAuditFields(actorId);

    try {
      const professional = await this.store.insert(id, {
        ...validation.value,
        specialtyIds,
        availability,
        institutionId,
        ...audit
      });
      return normalizeStoredProfessional(professional);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async replace(id, institutionId, businessData, actorId) {
    const existing = await this.getById(id, institutionId);
    if (!existing) {
      return null;
    }

    const validation = validateProfessionalReplace(businessData);
    if (!validation.ok) {
      throw new ProfessionalServiceError(400, validation.message, 'INVALID_PROFESSIONAL');
    }

    const specialtyIds = await this.assertSpecialties(institutionId, validation.value.specialtyIds);
    await this.assertLinkedUser(institutionId, validation.value.userId);
    const availability = await this.assertAvailability(
      institutionId,
      validation.value.availability
    );

    try {
      const saveOptions = await this.availabilitySaveOptions(id, institutionId, availability);
      const professional = await this.store.save(id, {
        ...validation.value,
        specialtyIds,
        availability,
        institutionId,
        createdAt: existing.createdAt,
        createdBy: existing.createdBy,
        updatedAt: new Date().toISOString(),
        updatedBy: actorId
      }, saveOptions);
      return normalizeStoredProfessional(professional);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async patch(id, institutionId, patchData, actorId) {
    const existing = await this.getById(id, institutionId);
    if (!existing) {
      return null;
    }

    const validation = validateProfessionalPatch(patchData);
    if (!validation.ok) {
      throw new ProfessionalServiceError(400, validation.message, 'INVALID_PROFESSIONAL');
    }

    const merged = { ...existing, ...validation.value };

    if (validation.value.specialtyIds !== undefined) {
      merged.specialtyIds = await this.assertSpecialties(institutionId, merged.specialtyIds);
    }

    if (validation.value.userId !== undefined) {
      await this.assertLinkedUser(institutionId, merged.userId);
    }

    if (validation.value.availability !== undefined) {
      merged.availability = await this.assertAvailability(
        institutionId,
        merged.availability
      );
    }

    try {
      const saveOptions = validation.value.availability !== undefined
        ? await this.availabilitySaveOptions(id, institutionId, merged.availability)
        : undefined;
      const professional = await this.store.save(id, {
        ...merged,
        institutionId,
        updatedAt: new Date().toISOString(),
        updatedBy: actorId
      }, saveOptions);
      return normalizeStoredProfessional(professional);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async setAvailability(id, institutionId, payload, actorId) {
    const existing = await this.getById(id, institutionId);
    if (!existing) {
      return null;
    }

    const validation = validateProfessionalAvailability(payload);
    if (!validation.ok) {
      throw new ProfessionalServiceError(400, validation.message, 'INVALID_AVAILABILITY');
    }

    const availability = await this.assertAvailability(institutionId, validation.value);

    try {
      const saveOptions = await this.availabilitySaveOptions(id, institutionId, availability);
      const professional = await this.store.save(id, {
        ...existing,
        availability,
        updatedAt: new Date().toISOString(),
        updatedBy: actorId
      }, saveOptions);
      return normalizeStoredProfessional(professional);
    } catch (error) {
      this.handleStoreError(error);
    }
  }

  async deactivate(id, institutionId, actorId) {
    return this.patch(id, institutionId, { active: false }, actorId);
  }

  async findDuplicateLicense(institutionId, licenseNumber, excludeId = null) {
    const key = professionalLicenseIndexId(institutionId, licenseNumber);
    const professionals = await this.store.listAll();
    return professionals.find(
      (item) =>
        item.id !== excludeId &&
        professionalLicenseIndexId(item.institutionId, item.licenseNumber) === key
    );
  }

  async checkIdentity(institutionId, query) {
    const parsed = parseProfessionalIdentityCheck(query);
    if (!parsed.ok) {
      throw new ProfessionalServiceError(parsed.status, parsed.message, 'INVALID_IDENTITY_CHECK');
    }

    const { documentType, documentNumber, cuil, excludeId } = parsed.value;
    const professionals = await this.listRawByInstitution(institutionId);

    for (const item of professionals) {
      if (excludeId && item.id === excludeId) {
        continue;
      }

      if (documentNumber && documentType) {
        const targetKey = professionalDocumentIndexId(
          institutionId,
          documentType,
          documentNumber
        );
        const itemKey = professionalDocumentIndexId(
          item.institutionId,
          item.documentType,
          item.documentNumber
        );
        if (targetKey === itemKey) {
          return {
            duplicate: true,
            match: {
              id: item.id,
              firstName: item.firstName,
              lastName: item.lastName,
              matchedBy: 'document'
            }
          };
        }
      }

      if (cuil) {
        const targetKey = professionalCuilIndexId(institutionId, cuil);
        const itemKey = professionalCuilIndexId(item.institutionId, item.cuil);
        if (targetKey === itemKey) {
          return {
            duplicate: true,
            match: {
              id: item.id,
              firstName: item.firstName,
              lastName: item.lastName,
              matchedBy: 'cuil'
            }
          };
        }
      }
    }

    return { duplicate: false };
  }
}
