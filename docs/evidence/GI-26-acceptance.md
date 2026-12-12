# GI-26 — criterios de aceptación y evidencia

Estado de trabajo del PR #49. Sólo se marca como respaldado aquello que tiene una evidencia reproducible; “pendiente” no equivale a fallo. Los plazos 24/48 h son una **decisión provisional** pendiente de ratificación en revisión independiente.

| Criterio | Estado | Evidencia verificable |
| --- | --- | --- |
| Registros clínicos persistidos en Firestore | Respaldado local/CI | `FirestoreClinicalRecordStore`; integración con emulador persiste y relee el documento. |
| Adjuntos privados en Supabase Storage de staging | Pendiente de ejecución real | Implementación y pruebas contractuales disponibles; ejecutar `npm run smoke:clinical:staging` con secretos de staging. No se marca hasta obtener salida `status: passed`. |
| Acceso exclusivo de profesional activo, autorizado y relacionado | Respaldado local | Middleware de cuenta + validación redundante en `ClinicalRecordService`; pruebas unitarias y matriz con emuladores. |
| Ventana configurable 24 h antes / 48 h después | Respaldado local | `clinical-access-policy.js`, variables de entorno y pruebas de límites/configuración. Decisión provisional. |
| Revocación por cancelación, ausencia o vencimiento | Respaldado local | Relectura del turno en cada operación y pruebas de estados/plazos. |
| Inmutabilidad de registros y correcciones | Respaldado local | Creación transaccional; adjuntos en subcolección; pruebas verifican que el documento original no cambia. |
| Confidencialidad | Respaldado local | Acceso cliente denegado por reglas, sin URLs públicas/firmadas, `private, no-store`, redacción y pruebas de permisos. La privacidad real del bucket queda pendiente del smoke. |
| Trazabilidad de accesos | Respaldado local | Eventos append-only `clinicalAccessAudit` en Firestore con IDs y request ID, sin contenido clínico; pruebas unitarias/integración. |
| Aplicación desde backend | Respaldado local | Todas las rutas invocan autorización del servicio; Angular sólo complementa UX. |
| Validación real en staging con datos ficticios | Pendiente | Requiere credenciales de staging no presentes en el workspace y despliegue del SHA del PR. |
| Revisión independiente | Pendiente | Sin reviews ni aprobación en PR #49 al iniciar esta iteración. |

## Comando de staging

```powershell
$env:APP_ENV='staging'
$env:GI26_STAGING_FIXTURE_ACK='synthetic-only'
npm run smoke:clinical:staging
```

Además se requieren las credenciales exclusivas de Firebase y Supabase staging listadas en `backend/.env.example`. No usar credenciales ni datos productivos. Adjuntar la salida JSON saneada, el SHA desplegado y la fecha de ejecución antes de cambiar el criterio de staging.

## Estado de flujo

- Trello: mantener en **REVISAR**.
- PR #49: abierto, sin aprobación ni merge.
- Ningún criterio pendiente debe marcarse como completado.
