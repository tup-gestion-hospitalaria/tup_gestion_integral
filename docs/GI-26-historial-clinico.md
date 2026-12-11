# GI-26 — Historial clínico y adjuntos privados

## Alcance y modelo

Los registros se almacenan en `patients/{patientId}/clinicalRecords/{recordId}` con tipo `antecedent`, `attention`, `observation` o `indication`, contenido, institución, paciente, profesional, autoría y fechas del servidor. No existe actualización ni borrado: una corrección crea otro registro con `correctsRecordId`, conservando íntegro el original.

Los adjuntos se guardan en Storage bajo `clinical/{institutionId}/{patientId}/{recordId}/{attachmentId}.{ext}`. El identificador y la ruta los genera el servidor. PDF, JPG y PNG se validan por MIME, extensión y magic bytes; el límite se configura con `CLINICAL_ATTACHMENT_MAX_BYTES` (10 MiB por defecto). Ante un fallo de persistencia de metadatos se elimina el objeto subido. No se generan URLs públicas ni tokens de descarga.

## Autorización cerrada

El repositorio y la tarjeta no contienen el texto íntegro del Estatuto. Para no ampliar permisos, GI-26 aplica la interpretación mínima: sólo un `professional` canónico, aprobado y activo, vinculado a un profesional activo de la misma institución y con al menos un turno no cancelado/ausente con el paciente puede operar. `admin`, `administrative`, `user` legado, cuentas pendientes/rechazadas/deshabilitadas, profesionales inactivos o sin relación reciben `403`. Esta interpretación requiere ratificación funcional cuando el Estatuto quede versionado.

Vincular un registro a un turno es opcional. Si se informa, el turno debe corresponder al mismo paciente, institución y profesional, y estar `confirmed` o `attended`. El historial no modifica el estado del turno.

Cada listado, detalle, alta, carga, vista previa y descarga revalida autorización. Firestore y Storage niegan todo acceso directo del cliente; sólo la API usa Admin SDK. Los logs y respuestas administrativas no incluyen contenido clínico; los campos de trazabilidad (`createdBy`, `updatedBy`, timestamps e IDs de recurso) quedan disponibles para GI-28.

## Staging

Se requiere un bucket Firebase configurado mediante `FIREBASE_STORAGE_BUCKET` y permisos de Storage para la service account de Render. Desplegar `storage.rules` junto con `firestore.rules` e índices. La habilitación o facturación del bucket es una operación administrativa fuera de este cambio y debe confirmarse antes de publicar.
