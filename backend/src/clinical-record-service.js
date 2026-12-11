import { CLINICAL_ATTACHMENT_TYPES, validateClinicalAttachment } from './clinical-attachment-store.js';

export class ClinicalRecordError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }

export class ClinicalRecordService {
  constructor({ recordStore, attachmentStore, patientService, professionalService, appointmentStore, maxAttachmentBytes = Number(process.env.CLINICAL_ATTACHMENT_MAX_BYTES ?? 10 * 1024 * 1024) }) {
    Object.assign(this, { recordStore, attachmentStore, patientService, professionalService, appointmentStore, maxAttachmentBytes });
  }
  async authorize(patientId, actor) {
    if (actor.role !== 'professional') throw new ClinicalRecordError(403, 'No tenés autorización clínica.', 'CLINICAL_ACCESS_DENIED');
    const patient = await this.patientService.getById(patientId);
    if (!patient || patient.institutionId && patient.institutionId !== actor.institutionId) throw new ClinicalRecordError(404, 'Paciente no encontrado.', 'PATIENT_NOT_FOUND');
    if (patient.active === false) throw new ClinicalRecordError(403, 'El paciente no está activo.', 'INACTIVE_PATIENT');
    const professional = await this.professionalService.getByUserId(actor.uid, actor.institutionId);
    if (!professional || professional.active === false) throw new ClinicalRecordError(403, 'No existe una vinculación profesional activa.', 'NO_CLINICAL_AUTHORIZATION');
    const appointments = await this.appointmentStore.listAll();
    const related = appointments.some((item) => item.institutionId === actor.institutionId && item.patientId === patientId && item.professionalId === professional.id && !['cancelled', 'absent'].includes(item.status));
    if (!related) throw new ClinicalRecordError(403, 'No existe autorización clínica para este paciente.', 'NO_CLINICAL_AUTHORIZATION');
    return { patient, professional };
  }
  async validateAppointmentLink(appointmentId, patientId, actor, professionalId) {
    if (!appointmentId) return;
    const appointment = await this.appointmentStore.findById(appointmentId);
    if (!appointment || appointment.patientId !== patientId || appointment.institutionId !== actor.institutionId || appointment.professionalId !== professionalId || !['confirmed', 'attended'].includes(appointment.status)) throw new ClinicalRecordError(400, 'El turno vinculado no es compatible con el registro clínico.', 'INVALID_APPOINTMENT_LINK');
  }
  async create(patientId, input, actor) {
    const { professional } = await this.authorize(patientId, actor);
    await this.validateAppointmentLink(input.appointmentId, patientId, actor, professional.id);
    const now = new Date().toISOString();
    const record = { id: this.recordStore.createId(), institutionId: actor.institutionId, patientId, professionalId: professional.id, authorName: `${professional.firstName ?? ''} ${professional.lastName ?? ''}`.trim() || actor.uid, ...input, version: 1, attachments: [], createdAt: now, createdBy: actor.uid, updatedAt: now, updatedBy: actor.uid };
    try { return await this.recordStore.create(patientId, record); } catch (error) { if (error.code === 'CORRECTION_NOT_FOUND') throw new ClinicalRecordError(404, error.message, error.code); throw error; }
  }
  async get(patientId, recordId, actor) { await this.authorize(patientId, actor); const record = await this.recordStore.findById(patientId, recordId); if (!record || record.institutionId !== actor.institutionId) return null; return record; }
  async list(patientId, { limit, cursor }, actor) { await this.authorize(patientId, actor); const records = (await this.recordStore.list(patientId)).filter((x) => x.institutionId === actor.institutionId).sort((a,b) => b.createdAt.localeCompare(a.createdAt)); const start = cursor ? records.findIndex((x) => x.id === cursor) + 1 : 0; const items = records.slice(start, start + limit); return { items, nextCursor: start + limit < records.length ? items.at(-1)?.id ?? null : null }; }
  async upload(patientId, recordId, file, actor) {
    const record = await this.get(patientId, recordId, actor); if (!record) return null;
    const validation = validateClinicalAttachment({ ...file, maxBytes: this.maxAttachmentBytes }); if (!validation.ok) throw new ClinicalRecordError(validation.status, validation.message, validation.code);
    const attachmentId = this.attachmentStore.createId(); const extension = CLINICAL_ATTACHMENT_TYPES.get(file.contentType).extension;
    const path = this.attachmentStore.path({ institutionId: actor.institutionId, patientId, recordId, attachmentId, extension });
    const metadata = { id: attachmentId, fileName: file.fileName, contentType: file.contentType, size: file.buffer.length, path, uploadedAt: new Date().toISOString(), uploadedBy: actor.uid };
    await this.attachmentStore.save(path, file.buffer, metadata);
    try { const updated = await this.recordStore.addAttachment(patientId, recordId, metadata); if (!updated) throw new Error('Registro no encontrado.'); return metadata; } catch (error) { await this.attachmentStore.delete(path); throw error; }
  }
  async download(patientId, recordId, attachmentId, actor) { const record = await this.get(patientId, recordId, actor); if (!record) return null; const attachment = record.attachments.find((x) => x.id === attachmentId); if (!attachment) return null; const file = await this.attachmentStore.read(attachment.path); return file ? { ...file, attachment } : null; }
}
