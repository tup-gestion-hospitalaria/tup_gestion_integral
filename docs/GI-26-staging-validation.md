# GI-26 — validación real y temporal en staging

Este procedimiento reutiliza el servicio Render, Firebase y el proyecto/bucket Supabase Free existentes. No crea infraestructura, no usa una API key de Render y no toca producción. Adapta el patrón de GI-19: una solicitud JSON versionada dispara por `push` una validación de sólo lectura; el despliegue y la restauración se realizan manualmente en Render.

## Decisión sobre Render API

Las API keys detalladas de Render se limitan por workspace y permisos de recursos/acciones, no por un único servicio. Una key con `Deploys: Run` puede ejecutar, cancelar o revertir despliegues de los servicios accesibles en ese workspace. Si producción comparte el workspace, no existe el aislamiento por servicio requerido para GI-26.

Por lo tanto:

- no crear ni cargar `RENDER_API_KEY`;
- no configurar `RENDER_STAGING_SERVICE_ID` en GitHub;
- Actions no modifica servicios, autodeploy ni deployments de Render;
- una persona opera exclusivamente `gestion-hospitalaria-api-staging` desde el Dashboard y comprueba el nombre del servicio antes de confirmar cada acción.

## 1. Comprobaciones previas

Antes de cargar secretos o desplegar:

1. Confirmar que el PR #49 está abierto, apunta a `develop`, su rama es `26-historial-clinico` y su CI está verde.
2. Confirmar que el workflow existe en la rama del PR y que sólo se dispara por cambios a `docs/evidence/GI-26-staging-request.json` mediante `push` a esa rama.
3. Consultar `API_BASE_URL/live` y anotar el SHA habitual, `branch=develop` y `appEnv=staging`.
4. En Render, abrir **gestion-hospitalaria-api-staging**, comprobar nuevamente el nombre y anotar la configuración actual de Auto-Deploy. No abrir ni modificar el servicio productivo.
5. En Supabase, usar el proyecto y bucket ya existentes; no pulsar **New project** ni **New bucket**.

## 2. Configuración existente de Supabase

Supabase Dashboard → proyecto de staging existente:

1. **Project Settings → API**: verificar la Project URL y una clave secreta de servidor (`secret` o la heredada `service_role`). Nunca usar `anon`/publishable en el backend.
2. **Storage → Buckets**: abrir el bucket clínico existente y confirmar **Public bucket = Off**.
3. Confirmar límite de `10485760` bytes.
4. Confirmar que los MIME permitidos sean únicamente `application/pdf`, `image/jpeg` e `image/png`.
5. Confirmar que no exista una policy pública de `SELECT`.

El smoke llama `getBucket`, carga un PDF sintético, lo recupera únicamente por la API backend, comprueba que el acceso anónimo directo falle y elimina el objeto en `finally`. Si la configuración difiere, falla sin crear ni corregir infraestructura.

## 3. Variables y secretos

### Render staging

Dashboard → **gestion-hospitalaria-api-staging** → **Environment**. Verificar valores actuales antes de editar:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `SUPABASE_STORAGE_BUCKET`
- `APP_ENV=staging`
- `FIREBASE_PROJECT_ID=tup-gestion-integral-staging`
- `CLINICAL_ATTACHMENT_MAX_BYTES=10485760`
- `CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS=24`
- `CLINICAL_ACCESS_AFTER_ATTENDED_HOURS=48`

Las ventanas de 24/48 horas son una **decisión provisional**. Si todos los valores ya son correctos, no guardar: una edición puede iniciar un deployment.

### GitHub environment `staging`

Repositorio → **Settings → Environments → staging**.

En **Environment secrets**, verificar los existentes y agregar sólo los faltantes:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `FIREBASE_SERVICE_ACCOUNT` (existente)
- `FIREBASE_WEB_API_KEY` (existente)
- `SMOKE_USER_EMAIL` (existente)
- `SMOKE_USER_PASSWORD` (existente)

En **Environment variables**:

- `SUPABASE_STORAGE_BUCKET`
- `API_BASE_URL` (existente)

No cargar secretos Render. No copiar valores a archivos versionados, PR, Trello, artefactos o logs. Autorizar temporalmente `26-historial-clinico` en **Deployment branches and tags**, conservando `develop`; retirarla al terminar.

## 4. Solicitud versionada y validaciones previas a secretos

El job `prepare` no declara `environment: staging`, por lo que no puede acceder a sus secretos. Antes de iniciar cualquier job con environment, exige:

- evento `push` y ref exacta `refs/heads/26-historial-clinico`;
- esquema conocido, PR `49` y rama declarada correcta;
- PR abierto, base `develop`, head branch correcta y `head.sha` igual al SHA del evento;
- SHAs completos en minúsculas;
- `requestBaseSha` igual al padre del commit de solicitud;
- `reviewedCommitSha` perteneciente al historial del PR;
- commit activo que modifica únicamente el JSON de solicitud;
- coherencia del SHA esperado con la fase.

La plantilla `phase=prepared` prueba el punto de entrada sin entrar al environment ni leer secretos. Para ejecutar una fase activa, modificar únicamente el JSON y crear un commit nuevo.

## 5. Despliegue temporal y fase `validate-pr`

1. Tomar como `reviewedCommitSha` el SHA de implementación inmediatamente anterior al commit de solicitud.
2. Anotar el SHA habitual de staging en `habitualCommitSha`.
3. En Render → servicio staging → **Manual Deploy → Deploy a specific commit**, pegar `reviewedCommitSha`. Render desactiva Auto-Deploy al desplegar un commit específico; anotar el estado que deberá restaurarse.
4. Esperar a que Render muestre el deployment como **Live** y comprobar `/live`: SHA exacto, `appEnv=staging`.
5. Cambiar sólo `docs/evidence/GI-26-staging-request.json`:
   - `phase`: `validate-pr`
   - `reviewedCommitSha` y `expectedCommitSha`: SHA desplegado
   - `requestBaseSha`: HEAD actual antes de crear el commit de solicitud
   - `habitualCommitSha`: SHA capturado antes del despliegue
   - incrementar `attempt` y actualizar `requestedAt`/`reason`
6. Commit y push sobre `26-historial-clinico`. No usar `workflow_dispatch`.

El workflow valida el deployment exacto y ejecuta únicamente con datos sintéticos: historial clínico, correcciones append-only, carga/descarga/vista previa, roles administrativos, relación asistencial, profesional activo, revocación por cancelación/ausencia/vencimiento, límites 24/48, acceso Firestore directo, acceso Supabase anónimo, inmutabilidad y auditoría sin contenido clínico.

Los artefactos contienen sólo los logs de los smokes y un resumen redactado. No se capturan respuestas de APIs administrativas ni valores de secretos. Los errores de limpieza se informan únicamente por cantidad, sin serializar objetos del proveedor.

## 6. Restauración y fase `validate-restoration`

La restauración no se considera completa por haber solicitado un deployment:

1. En el mismo servicio staging, **Manual Deploy → Deploy a specific commit** y seleccionar `habitualCommitSha`.
2. Esperar hasta que Render marque el deployment como **Live**.
3. Restaurar manualmente Auto-Deploy a su valor previo y confirmar que la rama configurada sea `develop`.
4. Comprobar visualmente que el servicio productivo no tuvo deployments ni cambios.
5. Cambiar sólo el JSON:
   - `phase`: `validate-restoration`
   - conservar `reviewedCommitSha` y `habitualCommitSha`
   - `expectedCommitSha`: `habitualCommitSha`
   - `requestBaseSha`: HEAD actual antes del nuevo commit
   - `manualChecks.autoDeployRestored`: `true`
   - `manualChecks.productionUntouched`: `true`
   - incrementar `attempt`
6. Commit y push.

La fase final exige `/ready` y `/live` saludables, SHA habitual exacto, `appEnv=staging`, `branch=develop` y login sintético. Luego retirar la rama temporal de las deployment branches de GitHub y comprobar que quede sólo `develop`.

## 7. Recuperación ante cancelación, timeout o fallo

Actions no despliega ni restaura, por lo que cancelar un run no inicia una mutación adicional. Si `validate-pr` se cancela, excede el tiempo o falla:

1. No repetir fixtures ni emitir otra validación mientras el SHA temporal siga servido.
2. Restaurar manualmente `habitualCommitSha` en el servicio staging.
3. Esperar estado **Live**, restaurar Auto-Deploy y rama `develop`.
4. Emitir una solicitud `validate-restoration` incrementando `attempt`.
5. Si la validación de restauración también se cancela, comprobar `/live` manualmente y volver a emitirla con un nuevo commit que modifique sólo el JSON.

Si el cleanup de fixtures falla, conservar el run y escalar la eliminación usando exclusivamente los identificadores sintéticos `gi26-smoke-*`; no borrar colecciones, buckets ni prefijos amplios.

## 8. Cierre

- Registrar URL del run, artefactos, SHA revisado, SHA habitual/restaurado y resultados en `docs/evidence/GI-26-acceptance.md`.
- Marcar únicamente criterios respaldados por evidencia del run.
- Mantener GI-26 en **REVISAR** y PR #49 abierto, sin aprobación propia ni merge, hasta la revisión independiente.
- No modificar `main`, `develop`, producción ni funcionalidades fuera del alcance.
