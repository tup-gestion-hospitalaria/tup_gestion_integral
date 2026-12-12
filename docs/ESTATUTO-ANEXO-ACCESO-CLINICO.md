# Anexo al Estatuto — acceso a información clínica

Este anexo incorpora la decisión funcional de GI-26 sin ampliar los permisos generales de los roles.

## Regla estatutaria

El historial clínico y sus documentos sólo pueden ser consultados o incorporados por una cuenta con rol canónico `professional` que esté aprobada y activa, vinculada a un profesional activo de la misma institución y que tenga una relación asistencial vigente con el paciente. `admin`, `administrative`, el rol legado `user` y cualquier cuenta pendiente, rechazada, deshabilitada o con roles inconsistentes no tienen acceso clínico.

La relación asistencial se acredita exclusivamente con un turno del mismo paciente, institución y profesional:

- `confirmed`: desde 24 horas antes del inicio hasta el fin programado del turno;
- `attended`: desde la apertura anterior y hasta 48 horas después de la fecha efectiva de atención (`attendedAt` o, transitoriamente, el timestamp servidor de la transición);
- `pending`, `cancelled` o `absent`: sin acceso.

Los plazos de 24 y 48 horas son una **decisión provisional**. Se configuran en backend mediante `CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS` y `CLINICAL_ACCESS_AFTER_ATTENDED_HOURS`; todo cambio requiere ratificación funcional y actualización de este anexo. La cancelación, ausencia o vencimiento revocan el acceso en la siguiente solicitud, sin depender de Angular ni de una sesión abierta.

## Garantías obligatorias

- Cada operación revalida cuenta, profesional, institución, turno, estado y ventana temporal en la API.
- Los registros clínicos en Firestore son append-only: no se actualizan ni eliminan; una corrección crea un registro nuevo enlazado al original.
- Los metadatos de adjuntos se almacenan en una subcolección separada para no modificar el registro clínico.
- Los documentos permanecen en un bucket privado de Supabase en staging y sólo atraviesan la API; no se entregan URLs públicas o firmadas.
- Cada acceso concedido o denegado genera un evento append-only en `clinicalAccessAudit`, sin contenido clínico ni credenciales.
- Firestore y Storage deniegan el acceso directo del cliente. Las reglas de negocio se aplican con credenciales servidoras exclusivamente desde backend.

Este anexo queda pendiente de revisión independiente junto con el PR #49 y no constituye aprobación ni autorización de merge.
