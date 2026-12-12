# GI-26 — criterios de aceptación y evidencia

Estado del PR #49. Sólo se marca como respaldado aquello que tiene evidencia reproducible. Los plazos 24/48 h son una **decisión provisional** pendiente de ratificación durante la revisión independiente.

## Matriz de aceptación

| Criterio | Estado | Evidencia verificable |
| --- | --- | --- |
| Registros clínicos persistidos en Firestore | Respaldado en staging | Run `48917853430`, artefacto `gi26-staging-bd12192a5392361d3c4c8a46d04f2527b2857838-attempt-1`: `clinicalHistory=true`, usando `tup-gestion-integral-staging`. |
| Adjuntos privados en Supabase Storage de staging | Respaldado en staging | Bucket existente `clinical-documents`: `bucketPublic=false`, MIME PDF/JPEG/PNG, máximo `10485760`, carga/descarga/vista previa exitosas. |
| Acceso exclusivo de profesional activo, autorizado y relacionado | Respaldado en staging | `rolesDenied`: `admin`, `administrative`, profesional no relacionado y profesional inactivo; acceso autorizado ejercido por profesional sintético válido. |
| Ventana configurable 24 h antes / 48 h después | Respaldado en staging, decisión provisional | `windows.beforeConfirmedHours=24`, `afterAttendedHours=48`, límites abiertos/cerrados ejercidos por el smoke. |
| Revocación por cancelación, ausencia o vencimiento | Respaldado en staging | `revocation=[cancelled, absent, expired]`. |
| Inmutabilidad de registros y correcciones | Respaldado en staging | `immutableRecord=true`; el smoke relee el documento original después de corrección y adjunto. |
| Confidencialidad | Respaldado en staging | `anonymousSupabaseDenied=true`, `directFirestoreDenied=true`, respuesta sin URLs públicas/firmadas y descarga `private, no-store`. |
| Trazabilidad de accesos | Respaldado en staging | `auditPersistedWithoutClinicalContent=true`; existen eventos concedidos y denegados sin contenido clínico ni nombre del archivo. |
| Aplicación desde backend | Respaldado en staging | Pruebas realizadas contra la API; acceso administrativo, Firestore cliente y Supabase anónimo denegados independientemente de Angular. |
| Validación real en staging con datos ficticios | Respaldado en staging | `fixtureType=synthetic`, SHA exacto `bd12192a5392361d3c4c8a46d04f2527b2857838`, `appEnv=staging`, ambos smokes `status=passed`. |
| Restauración del estado habitual | Respaldado en staging | Run `48918816687`: SHA `d8cdaf698da1cfb84a4ad2884be9714e2083b00b`, rama `develop`, `appEnv=staging`, `/ready` y `/live` saludables; Auto-Deploy `On Commit` confirmado manualmente. |
| Revisión independiente | Pendiente | PR #49 continúa abierto, sin aprobación propia ni merge. |

## Evidencia de staging — 2026-12-12

- Workflow run: `48917853430`.
- Job de prevalidación: `150449261214`, exitoso; comprobó evento, rama, PR, HEAD, historia y commit de solicitud de archivo único antes de entrar al environment.
- Job funcional: `150449314884`, exitoso en 49 segundos.
- SHA probado y servido: `bd12192a5392361d3c4c8a46d04f2527b2857838`.
- Solicitud versionada: commit `60745542591d021f6c745761658a88b496199c94`.
- Artefacto: `gi26-staging-bd12192a5392361d3c4c8a46d04f2527b2857838-attempt-1`, ID `16591968408`.
- Digest del artefacto: `sha256:c62be52cad22c7a5e7651fe9588da1cb76387506944f8e2fccb247b0f755c0fb`.
- Retención informada por GitHub: hasta `2027-01-11T02:14:39Z`.
- Escaneo local del artefacto por nombres de secretos, claves privadas, encabezados Authorization/Bearer y claves de proveedor: sin coincidencias.
- El workflow no realizó mutaciones en Render y no modificó producción.

## Evidencia de restauración — 2026-12-12

- Primera solicitud de restauración: run `48918652311`, bloqueado correctamente en el job sin secretos porque `fetch-depth: 2` no incluía el SHA revisado histórico.
- Corrección acotada: commit `18c8782cfd57f70ed6080411237421b5df09bf63`, con checkout completo para conservar la verificación de ancestralidad.
- Solicitud versionada final: commit `e38b86b3a08fb19d4f576aff5f60496ec937a56c`, intento `3`.
- Workflow run final: `48918816687`.
- Job de prevalidación: `150452531132`, exitoso y previo al acceso al environment.
- Job de restauración: `150452591485`, exitoso en 30 segundos.
- SHA restaurado: `d8cdaf698da1cfb84a4ad2884be9714e2083b00b`.
- Metadatos públicos: `branch=develop`, `appEnv=staging`; `/ready` y `/live` HTTP 200.
- Smoke autenticado: `status=passed`, un intento, Healthsites HTTP 200 con 300 resultados.
- Auto-Deploy: `On Commit`, confirmado manualmente después de que Render marcó el deployment como Live.
- Producción: confirmada sin cambios por la operadora.
- Artefacto: `gi26-staging-restoration-d8cdaf698da1cfb84a4ad2884be9714e2083b00b-attempt-3`, ID `16592730778`.
- Digest: `sha256:f3ac0d52ac0a5eece0f752433580d817fef25900bd2332e25efeceb5cef62d01`.
- Retención informada por GitHub: hasta `2027-01-11T02:23:35Z`.
- Escaneo local del artefacto por patrones de secretos: sin coincidencias.
- Policy temporal de GitHub retirada; el environment `staging` volvió a autorizar únicamente `develop`.

Salida funcional saneada:

```json
{
  "status": "passed",
  "fixtureType": "synthetic",
  "commitSha": "bd12192a5392361d3c4c8a46d04f2527b2857838",
  "firebaseProjectId": "tup-gestion-integral-staging",
  "bucket": "clinical-documents",
  "bucketPublic": false,
  "bucketMimeTypes": ["application/pdf", "image/jpeg", "image/png"],
  "bucketMaxBytes": 10485760,
  "clinicalHistory": true,
  "uploadDownloadPreview": true,
  "rolesDenied": ["admin", "administrative", "unlinked-professional", "inactive-professional"],
  "revocation": ["cancelled", "absent", "expired"],
  "windows": {
    "beforeConfirmedHours": 24,
    "afterAttendedHours": 48,
    "provisional": true
  },
  "immutableRecord": true,
  "auditPersistedWithoutClinicalContent": true,
  "directFirestoreDenied": true,
  "anonymousSupabaseDenied": true
}
```

## Estado de flujo

- Checklist técnico: todos los criterios funcionales y la restauración tienen evidencia real; sólo la revisión independiente permanece pendiente.
- Trello: mantener GI-26 en **REVISAR**; no marcar revisión independiente ni mover la tarjeta.
- PR #49: abierto, sin aprobación ni merge.
- Staging restaurado al SHA habitual, rama `develop`, `appEnv=staging`, Auto-Deploy `On Commit`.
- GitHub environment `staging`: deployment branch policy únicamente `develop`.
- Producción: sin cambios.
