# GI-26 — validación real y temporal en staging

Este procedimiento reutiliza el servicio Render, el proyecto Firebase y el proyecto/bucket Supabase Free ya existentes. No crea infraestructura y no toca producción. Sigue el criterio de GI-19: capturar el estado servido, desplegar un SHA completo, validar ese mismo SHA, conservar evidencia y restaurar el estado habitual.

## Estado previo verificado el 2026-12-11

- PR #49 abierto, sin review aprobatoria ni merge; HEAD `f48eff0234d77df49ace06d65d86de9fd9c53afe`.
- CI del HEAD: run `48912086493`, exitoso.
- Render staging servía `d8cdaf698da1cfb84a4ad2884be9714e2083b00b`, rama `develop`, `APP_ENV=staging`.
- GitHub environment `staging` contenía los secretos Firebase, pero no `SUPABASE_*` ni `RENDER_API_KEY`.
- La única deployment branch autorizada en `staging` era `develop`.

Los nombres y estados anteriores se obtuvieron sin leer valores secretos. Volver a comprobarlos inmediatamente antes de ejecutar porque son estado mutable.

## 1. Verificar el recurso Supabase existente

Supabase Dashboard → seleccionar el proyecto de staging existente:

1. **Project Settings → API**: copiar la Project URL para `SUPABASE_URL`. Para el backend usar una clave secreta de servidor (`secret` o la clave heredada `service_role`), nunca la clave `anon`/publishable.
2. **Storage → Buckets**: abrir el bucket clínico existente; no pulsar **New bucket**.
3. Confirmar **Public bucket = Off**.
4. Confirmar **File size limit = 10 MB binarios / 10 MiB (`10485760`)**.
5. Confirmar que los únicos MIME permitidos sean `application/pdf`, `image/jpeg` y `image/png`.
6. No agregar una policy pública de `SELECT`. Los clientes no reciben la clave servidor ni URLs firmadas; todas las operaciones pasan por la API.

El smoke consulta el bucket con `getBucket`, sube un PDF sintético, lo descarga por la API, prueba que su URL pública falle y elimina el objeto en `finally`. Si una propiedad difiere, falla sin crear otro bucket ni corregirla automáticamente.

## 2. Variables existentes en Render

Render Dashboard → servicio **gestion-hospitalaria-api-staging** → **Environment**:

1. Verificar, sin reemplazar valores que ya sean correctos, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_STORAGE_BUCKET` contra el proyecto/bucket del paso anterior.
2. Verificar `APP_ENV=staging`, `FIREBASE_PROJECT_ID=tup-gestion-integral-staging` y las credenciales Firebase exclusivas de staging.
3. Verificar `CLINICAL_ATTACHMENT_MAX_BYTES=10485760`.
4. Verificar `CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS=24` y `CLINICAL_ACCESS_AFTER_ATTENDED_HOURS=48`. Son una **decisión provisional**, no una regla definitiva.
5. No modificar el servicio productivo ni copiar credenciales entre entornos.

Si no hay diferencias, no guardar cambios: una edición de Environment puede disparar un redeploy. El ID `srv-…` del servicio se obtiene desde su URL/dashboard y se usa como variable, no como secreto.

## 3. Configurar el environment `staging` de GitHub

Repositorio → **Settings → Environments → staging**.

En **Environment secrets → Add secret**, agregar referencias al recurso existente:

- `SUPABASE_URL`: Project URL de staging.
- `SUPABASE_SECRET_KEY`: clave secreta servidor de staging.
- `RENDER_API_KEY`: clave limitada al workspace/servicio de staging, con permisos para leer/actualizar el servicio y ejecutar deploys.

En **Environment variables → Add variable**:

- `SUPABASE_STORAGE_BUCKET`: nombre exacto del bucket existente.
- `RENDER_STAGING_SERVICE_ID`: ID `srv-…` de `gestion-hospitalaria-api-staging`.

Ya existen `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_WEB_API_KEY`, `SMOKE_USER_EMAIL`, `SMOKE_USER_PASSWORD` y `API_BASE_URL`; verificar sus nombres, no duplicarlos a nivel repositorio. Los valores secretos no se pegan en issues, PR, Trello, logs ni archivos `.env` versionados.

Para autorizar esta ejecución sin ampliar permanentemente staging, en **Deployment branches and tags** agregar temporalmente la rama `26-historial-clinico`. Mantener `develop`. Eliminar la rama temporal después de la ejecución y comprobar que sólo quede `develop`.

## 4. Ejecución reproducible

1. Confirmar que el HEAD actual del PR sigue siendo el SHA solicitado y que su CI está verde.
2. GitHub → **Actions → Validate GI-26 temporarily in staging → Run workflow**.
3. Seleccionar la rama `26-historial-clinico`.
4. Informar `pr_number=49` y el SHA completo del HEAD.
5. El workflow comprueba que el SHA siga siendo HEAD del PR, captura SHA/rama/autodeploy actuales, desactiva temporalmente autodeploy, despliega el commit exacto mediante Render API y espera que `/live` publique ese SHA con `appEnv=staging`.
6. Ejecuta login y smoke de deploy, luego crea sólo fixtures con prefijo `gi26-smoke-`: cuatro usuarios sintéticos, un paciente, un profesional, un turno, registros, auditorías y un PDF ficticio.
7. Valida historial, corrección append-only, carga/descarga/vista previa, roles admin/administrative, profesional no vinculado/inactivo, cancelación, ausencia, vencimiento, límites 24/48, acceso Firestore directo, acceso Supabase anónimo, caché y ausencia de contenido clínico en auditoría.
8. El bloque `always()` vuelve a desplegar el SHA capturado y restaura exactamente `autoDeployTrigger`, aun cuando el smoke falle.
9. Descargar el artefacto `gi26-staging-<SHA>`. No contiene tokens ni claves.

## 5. Cierre y restauración

Antes de considerar terminada la ejecución:

- `/live` debe volver al SHA previo, rama `develop`, `appEnv=staging`.
- Render debe volver al valor de autodeploy capturado (`commit`, `checksPass` u `off`).
- GitHub environment `staging` debe volver a permitir sólo `develop`.
- No deben quedar usuarios ni documentos `gi26-smoke-*`, objetos `clinical/gi26-smoke-*` ni auditorías del fixture.
- Registrar run, artefacto, SHA temporal, SHA restaurado y resultados en `docs/evidence/GI-26-acceptance.md`.
- Mantener Trello en **REVISAR** y el PR abierto, sin aprobación propia ni merge, hasta la revisión independiente.

Si falla la restauración automática, no repetir pruebas: restaurar primero desde Render al SHA anotado en `state-before.txt`, restablecer el autodeploy indicado allí y validar `/live` con el workflow de rollback de GI-19.
