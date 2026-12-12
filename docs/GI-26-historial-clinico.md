# GI-26 — Historial clínico y adjuntos privados

## Alcance y persistencia

Los registros se almacenan en Firestore bajo `patients/{patientId}/clinicalRecords/{recordId}` con tipo `antecedent`, `attention`, `observation` o `indication`, contenido, institución, paciente, profesional, autoría y fecha del servidor. Son append-only: no hay endpoints de actualización o borrado y una corrección crea otro registro con `correctsRecordId`, conservando íntegro el original.

Los metadatos de documentos se almacenan en `patients/{patientId}/clinicalRecords/{recordId}/attachments/{attachmentId}`. Separarlos evita modificar el documento clínico cuando se incorpora un adjunto. El API los compone en la respuesta por compatibilidad con la interfaz.

Los binarios usan la ruta `clinical/{institutionId}/{patientId}/{recordId}/{attachmentId}.{ext}`. El servidor genera identificador y ruta internamente; **no se expone `path` en las respuestas JSON** (solo metadatos visibles para el cliente). PDF, JPG y PNG se validan por MIME, extensión y magic bytes; el límite se configura con `CLINICAL_ATTACHMENT_MAX_BYTES` (10 MiB por defecto). Si falla la persistencia de metadatos se elimina el objeto subido. No se generan URLs públicas, firmadas ni tokens de descarga: vista previa y descarga siempre pasan por la API.

El alta y el detalle JSON del historial aceptan cuerpos de hasta **64 KiB** para admitir contenidos de hasta 10.000 caracteres; el resto de la API conserva el límite global de 8 KiB.

## Autorización cerrada y ventana temporal

Sólo accede una cuenta `professional` canónica, aprobada y activa, vinculada a un profesional con `active: true` en el documento almacenado de la misma institución y al paciente con `active: true` mediante un turno vigente. La autorización resuelve el profesional por `professionalUsers/{uid}` y consulta únicamente los turnos de esa institución, paciente y profesional (no escanea colecciones completas). `admin`, `administrative`, `user` legado, cuentas pendientes/rechazadas/deshabilitadas, roles inconsistentes y profesionales inactivos reciben `403`.

El listado pagina en Firestore por `institutionId` y `createdAt` descendente; hidrata adjuntos solo de la página actual. Un `cursor` inválido responde `400` con código `INVALID_CURSOR`.

La relación se reevalúa en backend para cada listado, detalle, alta, carga, vista previa o descarga:

- turno `confirmed`: desde 24 horas antes de `startsAt` hasta `endsAt`;
- turno `attended`: desde la apertura anterior hasta 48 horas después de `attendedAt` o del timestamp servidor de la transición;
- turno `pending`, `cancelled` o `absent`: acceso revocado;
- plazo vencido, paciente o profesional ajeno/inactivo: acceso denegado.

Los valores iniciales 24/48 son una **decisión provisional** configurable con `CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS` y `CLINICAL_ACCESS_AFTER_ATTENDED_HOURS`. Vincular un registro a un turno sigue siendo opcional, pero si se informa ese turno también debe estar dentro de la ventana vigente. Ver [Anexo al Estatuto](ESTATUTO-ANEXO-ACCESO-CLINICO.md).

## Confidencialidad y trazabilidad

Firestore y Storage niegan todo acceso directo del cliente. Sólo la API usa credenciales servidoras. Cada decisión de acceso se persiste de forma append-only en `clinicalAccessAudit` con acción, resultado, motivo, actor, institución, paciente, profesional, turno, IDs de recurso, request ID y timestamp. No se guardan contenido clínico, nombres de archivo, binarios, tokens ni secretos en la auditoría o logs.

Las respuestas de documentos usan `Cache-Control: private, no-store`. La clave de Supabase existe sólo en backend, no se registra y nunca llega a Angular.

## Proveedores por entorno

- **Staging:** bucket privado Supabase configurado con `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_STORAGE_BUCKET`; el inicio falla cerrado si falta una variable. El bucket existente debe admitir exclusivamente PDF/JPEG/PNG y limitar cada archivo a 10 MiB.
- **Desarrollo y CI:** Firebase Storage Emulator conserva pruebas reproducibles sin Internet ni secretos reales.
- **Producción:** no se modifica en GI-26; conserva su proveedor vigente hasta una migración independiente aprobada.
- **Registros y auditoría:** Firestore en todos los entornos.

## Verificación

`npm run smoke:clinical:staging` valida con datos exclusivamente ficticios el bucket real privado, carga/descarga/vista previa/eliminación, denegación anónima, persistencia y reglas Firestore, roles, relación asistencial, revocaciones, límites 24/48, metadatos separados, inmutabilidad y auditoría. Tiene guardas que exigen `APP_ENV=staging`, una cuenta de servicio cuyo `project_id` contenga `staging`, el SHA desplegado exacto y `GI26_STAGING_FIXTURE_ACK=synthetic-only`; limpia sus fixtures al finalizar.

El despliegue temporal reproducible y la configuración de GitHub, Render y el bucket existente se detallan en [GI-26 — validación real en staging](GI-26-staging-validation.md).

La evidencia y el estado de cada criterio se registran en [GI-26-acceptance.md](evidence/GI-26-acceptance.md). El smoke real y la aceptación funcional deben ejecutarse por separado en staging antes del merge. La tarjeta permanece en REVISAR y el PR #49 no debe aprobarse ni mergearse hasta la revisión independiente.
