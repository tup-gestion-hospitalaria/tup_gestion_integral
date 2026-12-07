/**
 * Identificador de la institución de esta instalación (un deploy = una institución).
 * Se define en el entorno del backend; el alta del documento en Firestore es vía backoffice.
 */
export function getDeploymentInstitutionId() {
  const raw = process.env.INSTITUTION_ID;
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  return trimmed || null;
}