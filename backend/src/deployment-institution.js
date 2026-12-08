/**
 * Identificador de la institución de esta instalación (un deploy = una institución).
 * Se define en el entorno del backend; el alta del documento en Firestore es vía backoffice.
 */
const INSTITUTION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function getDeploymentInstitutionId(env = process.env) {
  const raw = env.INSTITUTION_ID;
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (!INSTITUTION_ID_PATTERN.test(trimmed)) {
    throw new Error(
      'INSTITUTION_ID debe ser un ID de documento Firestore válido (1-128 caracteres alfanuméricos, guion o guion bajo).'
    );
  }

  return trimmed;
}
