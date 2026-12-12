import { CLINICAL_ATTACHMENT_TYPES, validateClinicalAttachment } from './clinical-attachment-store.js';
import { clinicalAccessConfig, evaluateClinicalAccess } from './clinical-access-policy.js';
import { normalizeStoredProfessional } from './professional-schema.js';

export class ClinicalRecordError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

function stripAttachmentPath(attachment) {
  if (!attachment) return attachment;
  const { path: _path, ...rest } = attachment;
  return rest;
}

function stripRecordPaths(record) {
  if (!record) return record;
  return {
    ...record,
    attachments: (record.attachments ?? []).map(stripAttachmentPath)
  };
}

export class ClinicalRecordService {
  constructor({ recordStore, attachmentStore, auditStore, patientService, professionalService, appointmentStore, maxAttachmentBytes = Number(process.env.CLINICAL_ATTACHMENT_MAX_BYTES ?? 10 * 1024 * 1024), accessConfig = clinicalAccessConfig(), now = () => new Date() }) {
    Object.assign(this, { recordStore, attachmentStore, auditStore, patientService, professionalService, appointmentStore, maxAttachmentBytes, accessConfig, now });
  }

  async audit(patientId, actor, action, result, reason, resource = {}, grant = {}) {
    await this.auditStore.append({
      action, result, reason,
      actorUid: actor.uid ?? null,
      actorRole: actor.role ?? null,
      institutionId: actor.institutionId ?? null,
      patientId,
      professionalId: grant.professional?.id ?? null,
      appointmentId: grant.appointment?.id ?? null,
      recordId: resource.recordId ?? null,
      attachmentId: resource.attachmentId ?? null,
      requestId: actor.requestId ?? null,
      occurredAt: this.now().toISOString()
    });
  }

  async deny(patientId, actor, action, reason, resource = {}, status = 403, code = 'CLINICAL_ACCESS_DENIED') {
    await this.audit(patientId, actor, action, 'denied', reason, resource);
    throw new ClinicalRecordError(status, 'No tenés autorización clínica para este paciente.', code);
  }

  async authorize(patientId, actor, action, resource = {}) {
    const accountAllowed = actor.role === 'professional'
      && actor.profileRole === 'professional'
      && actor.status === 'approved'
      && actor.active === true;
    if (!accountAllowed) return this.deny(patientId, actor, action, 'ACCOUNT_NOT_AUTHORIZED', resource);

    const patient = await this.patientService.getById(patientId);
    if (!patient || (patient.institutionId && patient.institutionId !== actor.institutionId)) {
      return this.deny(patientId, actor, action, 'PATIENT_NOT_FOUND_OR_FOREIGN', resource, 404, 'PATIENT_NOT_FOUND');
    }
    if (patient.active !== true) return this.deny(patientId, actor, action, 'INACTIVE_PATIENT', resource);

    const storedProfessional = await this.professionalService.findStoredByUserId(actor.uid, actor.institutionId);
    if (!storedProfessional || storedProfessional.active !== true) {
      return this.deny(patientId, actor, action, 'INACTIVE_OR_UNLINKED_PROFESSIONAL', resource);
    }
    const professional = normalizeStoredProfessional(storedProfessional);

    const related = await this.appointmentStore.listForClinicalAccess(
      actor.institutionId,
      patientId,
      professional.id
    );
    const evaluations = related.map((appointment) => ({ appointment, evaluation: evaluateClinicalAccess(appointment, this.now(), this.accessConfig) }));
    const grant = evaluations.find(({ evaluation }) => evaluation.allowed);
    if (!grant) {
      const reason = evaluations.some(({ evaluation }) => evaluation.reason === 'APPOINTMENT_REVOKED')
        ? 'APPOINTMENT_REVOKED_OR_WINDOW_EXPIRED'
        : 'NO_APPOINTMENT_IN_ACCESS_WINDOW';
      return this.deny(patientId, actor, action, reason, resource);
    }

    const authorization = { patient, professional, appointment: grant.appointment };
    await this.audit(patientId, actor, action, 'granted', grant.evaluation.reason, resource, authorization);
    return authorization;
  }

  async validateAppointmentLink(appointmentId, patientId, actor, professionalId) {
    if (!appointmentId) return;
    const appointment = await this.appointmentStore.findById(appointmentId);
    const evaluation = evaluateClinicalAccess(appointment, this.now(), this.accessConfig);
    if (!appointment || appointment.patientId !== patientId || appointment.institutionId !== actor.institutionId || appointment.professionalId !== professionalId || !evaluation.allowed) {
      throw new ClinicalRecordError(400, 'El turno vinculado no es compatible o está fuera de la ventana de acceso.', 'INVALID_APPOINTMENT_LINK');
    }
  }

  async create(patientId, input, actor) {
    const { professional } = await this.authorize(patientId, actor, 'clinical-record.create');
    await this.validateAppointmentLink(input.appointmentId, patientId, actor, professional.id);
    const createdAt = this.now().toISOString();
    const record = {
      id: this.recordStore.createId(), institutionId: actor.institutionId, patientId,
      professionalId: professional.id,
      authorName: `${professional.firstName ?? ''} ${professional.lastName ?? ''}`.trim() || actor.uid,
      ...input, version: 1, createdAt, createdBy: actor.uid
    };
    try {
      const saved = await this.recordStore.create(patientId, record);
      return { ...saved, attachments: [] };
    } catch (error) {
      if (error.code === 'CORRECTION_NOT_FOUND') throw new ClinicalRecordError(404, error.message, error.code);
      throw error;
    }
  }

  async get(patientId, recordId, actor) {
    await this.authorize(patientId, actor, 'clinical-record.read', { recordId });
    const record = await this.recordStore.findById(patientId, recordId);
    if (!record || record.institutionId !== actor.institutionId) return null;
    return stripRecordPaths(record);
  }

  async list(patientId, { limit, cursor }, actor) {
    await this.authorize(patientId, actor, 'clinical-record.list');
    try {
      const page = await this.recordStore.list(patientId, {
        limit,
        cursor,
        institutionId: actor.institutionId
      });
      return {
        items: page.items.map(stripRecordPaths),
        nextCursor: page.nextCursor
      };
    } catch (error) {
      if (error.code === 'INVALID_CURSOR') {
        throw new ClinicalRecordError(400, 'El cursor de paginación no es válido.', 'INVALID_CURSOR');
      }
      throw error;
    }
  }

  async upload(patientId, recordId, file, actor) {
    await this.authorize(patientId, actor, 'clinical-attachment.upload', { recordId });
    const record = await this.recordStore.findById(patientId, recordId);
    if (!record || record.institutionId !== actor.institutionId) return null;
    const validation = validateClinicalAttachment({ ...file, maxBytes: this.maxAttachmentBytes });
    if (!validation.ok) throw new ClinicalRecordError(validation.status, validation.message, validation.code);
    const attachmentId = this.attachmentStore.createId();
    const extension = CLINICAL_ATTACHMENT_TYPES.get(file.contentType).extension;
    const path = this.attachmentStore.path({ institutionId: actor.institutionId, patientId, recordId, attachmentId, extension });
    const metadata = { id: attachmentId, fileName: file.fileName, contentType: file.contentType, size: file.buffer.length, path, uploadedAt: this.now().toISOString(), uploadedBy: actor.uid };
    await this.attachmentStore.save(path, file.buffer, metadata);
    try {
      const updated = await this.recordStore.addAttachment(patientId, recordId, metadata);
      if (!updated) throw new Error('Registro no encontrado.');
      return stripAttachmentPath(metadata);
    } catch (error) {
      await this.attachmentStore.delete(path);
      throw error;
    }
  }

  async download(patientId, recordId, attachmentId, actor, action = 'clinical-attachment.download') {
    await this.authorize(patientId, actor, action, { recordId, attachmentId });
    const record = await this.recordStore.findById(patientId, recordId);
    if (!record || record.institutionId !== actor.institutionId) return null;
    const attachment = record.attachments.find((item) => item.id === attachmentId);
    if (!attachment) return null;
    const file = await this.attachmentStore.read(attachment.path);
    return file ? { ...file, attachment } : null;
  }
}