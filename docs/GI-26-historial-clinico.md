# GI-26 — Historial clínico y adjuntos privados

## Alcance y modelo

Los registros se almacenan en `patients/{patientId}/clinicalRecords/{recordId}` con tipo `antecedent`, `attention`, `observation` o `indication`, contenido, institución, paciente, profesional, autoría y fechas del servidor. No existe actualización ni borrado: una corrección crea otro registro con `correctsRecordId`, conservando íntegro el original.

Los adjuntos se guardan bajo `clinical/{institutionId}/{patientId}/{recordId}/{attachmentId}.{ext}`. El identificador y la ruta los genera el servidor. PDF, JPG y PNG se validan por MIME, extensión y magic bytes; el límite se configura con `CLINICAL_ATTACHMENT_MAX_BYTES` (10 MiB por defecto). Ante un fallo de persistencia de metadatos se elimina el objeto subido. No se generan URLs públicas, firmadas ni tokens de descarga: vista previa y descarga siempre pasan por la API y vuelven a ejecutar la autorización clínica.

## Autorización cerrada

El repositorio y la tarjeta no contienen el texto íntegro del Estatuto. Para no ampliar permisos, GI-26 aplica la interpretación mínima: sólo un `professional` canónico, aprobado y activo, vinculado a un profesional activo de la misma institución y con al menos un turno no cancelado/ausente con el paciente puede operar. `admin`, `administrative`, `user` legado, cuentas pendientes/rechazadas/deshabilitadas, profesionales inactivos o sin relación reciben `403`. Esta interpretación requiere ratificación funcional cuando el Estatuto quede versionado.

Vincular un registro a un turno es opcional. Si se informa, el turno debe corresponder al mismo paciente, institución y profesional, y estar `confirmed` o `attended`. El historial no modifica el estado del turno.

Cada listado, detalle, alta, carga, vista previa y descarga revalida autorización. Firestore y Storage niegan todo acceso directo del cliente; sólo la API usa credenciales de servidor. Los logs y respuestas administrativas no incluyen contenido clínico; los campos de trazabilidad (`createdBy`, `updatedBy`, timestamps e IDs de recurso) quedan disponibles para GI-28.

## Proveedores por entorno

- **Staging:** usa el bucket privado de Supabase Storage configurado con `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_STORAGE_BUCKET`. La clave secreta existe sólo en Render/backend, nunca se entrega al frontend y no se registra en logs. El inicio falla de forma cerrada si falta alguna variable. El bucket debe conservar el límite de 10 MB y permitir únicamente `application/pdf`, `image/jpeg` e `image/png`.
- **Desarrollo y CI:** conservan Firebase Storage Emulator, `storage.rules` y `firebase.json`; no necesitan Internet ni credenciales de Supabase.
- **Producción:** no cambia en GI-26 y conserva su configuración vigente de Firebase Storage.

La sustitución en staging evita activar Firebase Blaze. Antes del merge, otro integrante debe ratificar la decisión y verificar en el proyecto `sgih-storage-staging` que `clinical-documents` siga privado, que las restricciones del bucket coincidan con las validaciones de la API y que las operaciones reales de carga, descarga y eliminación funcionen sin exponer URLs.
