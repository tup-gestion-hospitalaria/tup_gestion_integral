export const CLINICAL_RECORD_TYPES = ['antecedent', 'attention', 'observation', 'indication'];

export function validateClinicalRecordInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, message: 'El cuerpo es obligatorio.' };
  }
  const type = String(input.type ?? '').trim();
  const content = String(input.content ?? '').trim();
  if (!CLINICAL_RECORD_TYPES.includes(type)) {
    return { ok: false, message: 'El tipo de registro clínico no es válido.' };
  }
  if (content.length < 1 || content.length > 10000) {
    return { ok: false, message: 'El contenido debe tener entre 1 y 10000 caracteres.' };
  }
  const appointmentId = input.appointmentId == null ? null : String(input.appointmentId).trim();
  const correctsRecordId = input.correctsRecordId == null
    ? null
    : String(input.correctsRecordId).trim();
  return { ok: true, value: { type, content, appointmentId: appointmentId || null, correctsRecordId: correctsRecordId || null } };
}

export function parseClinicalRecordListQuery(query = {}) {
  const limit = Number(query.limit ?? 20);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return { ok: false, message: 'limit debe ser un entero entre 1 y 100.' };
  }
  const cursor = query.cursor ? String(query.cursor) : null;
  return { ok: true, value: { limit, cursor } };
}
