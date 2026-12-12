import { ClinicalRecordError } from './clinical-record-service.js';
import { parseClinicalRecordListQuery, validateClinicalRecordInput } from './clinical-record-schema.js';

function sendError(error, response) {
  if (error instanceof ClinicalRecordError) return response.status(error.status).json({ code: error.code, message: error.message });
  throw error;
}

async function readLimitedBody(request, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) {
      throw new ClinicalRecordError(413, 'El archivo supera el tamaño máximo permitido.', 'FILE_TOO_LARGE');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

export function registerClinicalRecordRoutes(app, { clinicalRecordService, authenticatedUsers, maxAttachmentBytes }) {
  // El servicio hace la autorización clínica completa para poder auditar también
  // las denegaciones de cuentas autenticadas pendientes, inactivas o sin institución.
  const chain = [...authenticatedUsers];
  const actor = (request) => ({
    uid: request.user.uid, role: request.user.role, profileRole: request.user.profileRole,
    status: request.user.status, active: request.user.active,
    institutionId: request.user.institutionId ?? null, requestId: request.id
  });
  const base = '/api/v1/patients/:patientId/clinical-records';
  app.get(base, chain, async (request, response, next) => { try { const parsed = parseClinicalRecordListQuery(request.query); if (!parsed.ok) return response.status(400).json({ code: 'INVALID_QUERY', message: parsed.message }); response.json(await clinicalRecordService.list(request.params.patientId, parsed.value, actor(request))); } catch (error) { try { sendError(error, response); } catch (e) { next(e); } } });
  app.post(base, chain, async (request, response, next) => { try { const parsed = validateClinicalRecordInput(request.body); if (!parsed.ok) return response.status(400).json({ code: 'INVALID_CLINICAL_RECORD', message: parsed.message }); response.status(201).json(await clinicalRecordService.create(request.params.patientId, parsed.value, actor(request))); } catch (error) { try { sendError(error, response); } catch (e) { next(e); } } });
  app.get(`${base}/:recordId`, chain, async (request, response, next) => { try { const value = await clinicalRecordService.get(request.params.patientId, request.params.recordId, actor(request)); if (!value) return response.status(404).json({ message: 'Registro clínico no encontrado.' }); response.json(value); } catch (error) { try { sendError(error, response); } catch (e) { next(e); } } });
  app.post(`${base}/:recordId/attachments`, chain, async (request, response, next) => { try { const fileName = String(request.get('x-file-name') ?? ''); const buffer = await readLimitedBody(request, maxAttachmentBytes); const attachment = await clinicalRecordService.upload(request.params.patientId, request.params.recordId, { buffer, contentType: request.get('content-type')?.split(';')[0], fileName }, actor(request)); if (!attachment) return response.status(404).json({ message: 'Registro clínico no encontrado.' }); response.status(201).json(attachment); } catch (error) { try { sendError(error, response); } catch (e) { next(e); } } });
  const download = async (request, response, next, inline) => { try { const value = await clinicalRecordService.download(request.params.patientId, request.params.recordId, request.params.attachmentId, actor(request), inline ? 'clinical-attachment.preview' : 'clinical-attachment.download'); if (!value) return response.status(404).json({ message: 'Adjunto no encontrado.' }); response.set('Content-Type', value.attachment.contentType); response.set('Content-Length', String(value.buffer.length)); response.set('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(value.attachment.fileName)}`); response.set('Cache-Control', 'private, no-store'); response.send(value.buffer); } catch (error) { try { sendError(error, response); } catch (e) { next(e); } } };
  app.get(`${base}/:recordId/attachments/:attachmentId/download`, chain, (req,res,next) => download(req,res,next,false));
  app.get(`${base}/:recordId/attachments/:attachmentId/preview`, chain, (req,res,next) => download(req,res,next,true));
}
