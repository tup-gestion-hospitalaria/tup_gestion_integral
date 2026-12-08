# GI-19 — Runbook de despliegue reproducible

Este runbook reemplaza el diseño inicial de GI-19. Ningún despliegue real, prueba de Healthsites ni rollback se considera aprobado hasta registrar su URL, SHA y resultado.

## Contrato de entornos

| Entorno    | Rama      | Render                             | Firebase               | `APP_ENV`    |
| ---------- | --------- | ---------------------------------- | ---------------------- | ------------ |
| Staging    | `develop` | `gestion-hospitalaria-api-staging` | proyecto independiente | `staging`    |
| Producción | `main`    | `gestion-hospitalaria-api`         | `tup-gestion-integral` | `production` |

Staging no puede compartir Auth, Firestore, Hosting, service accounts, usuarios de smoke ni secretos con producción. El build de staging falla si encuentra la API o el proyecto Firebase productivos. `render.yaml` fija las ramas explícitamente.

No cambiar todavía el servicio productivo de Render desde `develop` a `main` si `main` no contiene el commit que se quiere publicar: eso desplegaría código antiguo. Primero se valida staging, luego se promueve el mismo cambio a `main` y recién entonces se sincroniza/verifica la rama del servicio productivo.

## Runtime reproducible

- Node `24.14.1`: `.nvmrc`, `.node-version`, `package.json`, CI y Render.
- npm `11.11.0`: `packageManager`, CI y comando de build de Render.
- `.npmrc` activa `engine-strict`; las instalaciones usan `npm ci`.

## Checks y SHA desplegado

`GET /live`, `GET /health` y `GET /ready` exponen `status` y `deploy` con `commitSha`, `branch` y `appEnv`. El smoke espera que `/live` y `/ready` devuelvan el SHA completo esperado y el entorno correcto. Una instancia sana con un commit anterior no puede aprobarlo.

Después autentica un usuario técnico mediante Firebase Auth y comprueba que `GET /api/v1/healthsites` responda HTTP 200 y un array con la estructura esperada. Los tokens sólo viven en memoria y no se imprimen. Healthsites no forma parte de `/ready`: una caída externa falla el smoke funcional, pero no retira toda la API del balanceador.

## Configuración manual obligatoria

### 1. Firebase staging (recurso nuevo)

Antes de crearlo, revisar cuotas. Usar inicialmente el plan Spark; no habilitar facturación ni funciones que exijan Blaze. Aunque Hosting/Auth/Firestore tienen cuotas gratuitas, el recurso es independiente y debe ser autorizado por el owner.

1. Firebase Console → **Add project** → crear un proyecto exclusivo de staging.
2. Project settings → **Your apps** → registrar una Web App y guardar su objeto de configuración para `FIREBASE_WEB_CONFIG_JSON`.
3. Authentication → **Sign-in method** → habilitar Email/Password.
4. Firestore Database → crear la base y desplegar desde una estación autenticada: `firebase deploy --project <staging-project-id> --only firestore:rules,firestore:indexes`.
5. Project settings → **Service accounts** → generar una cuenta/clave sólo para staging. No copiarla al repositorio.
6. Authentication → **Users** → crear un usuario técnico exclusivo. Crear su documento `users/<uid>` con `status: "approved"`, `active: true` y `role: "user"`.

Verificación: el ID del proyecto y `authDomain` deben ser distintos de producción; el usuario técnico no debe existir en el proyecto productivo.

### 2. Render staging (recurso nuevo)

El Blueprint propone plan `free`. Render puede aplicar límites de horas, suspensión por inactividad o cargos si la cuenta tiene facturación/uso excedente configurado. Revisar el resumen antes de confirmar; no cambiar el plan productivo.

1. Render Dashboard → **New +** → **Blueprint** → seleccionar este repositorio.
2. Crear sólo `gestion-hospitalaria-api-staging` y confirmar `branch: develop`, `plan: free`, health check `/ready`, Node `24.14.1` y `APP_ENV=staging`.
3. Service → **Environment** → cargar los valores Firebase de staging: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
4. Cargar `HEALTHSITES_API_KEY` y `CORS_ALLOWED_ORIGINS=https://<staging-project-id>.web.app`.
5. Configurar `INSTITUTION_ID` con el ID de un documento `institutions/{id}` creado
   exclusivamente en Firestore staging. No copiar el ID de producción ni usar una ruta
   (`institutions/...`); el valor es sólo el ID del documento.
6. Settings → **Build & Deploy** → verificar Auto-Deploy `On Commit` y rama `develop`.

Verificación: `/live` debe mostrar `branch: "develop"`, `appEnv: "staging"` y el SHA actual de `develop`.

### 3. GitHub Environments

GitHub → repository **Settings** → **Environments**:

1. Crear `staging`; limitar deployment branches a `develop`.
2. Crear `production`; limitar deployment branches a `main` y, si está disponible, exigir aprobación manual.
3. En cada entorno crear variables: `API_BASE_URL` (Render sin `/api`), `BACKEND_API_URL` (con `/api`), `FIREBASE_PROJECT_ID` y `WEB_BASE_URL`.
4. En cada entorno crear secretos: `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_WEB_CONFIG_JSON`, `FIREBASE_WEB_API_KEY`, `SMOKE_USER_EMAIL` y `SMOKE_USER_PASSWORD`. Aunque la configuración de una app web Firebase no otorga acceso administrativo, se guarda como secreto para que su JSON multilínea no aparezca en el encabezado de los steps de Actions.

No pegar secretos en comentarios, logs ni variables de repositorio. Al ejecutar un workflow, el job debe indicar el environment correcto y no mostrar valores.

### 4. Render producción, después de la promoción

Cuando `main` ya contenga el commit validado: Render → `gestion-hospitalaria-api` → **Settings** → **Build & Deploy** → Branch `main`, Auto-Deploy `On Commit`; Environment → `NODE_VERSION=24.14.1` y `APP_ENV=production`. Verificar que los secretos sigan siendo productivos.

## Automatización

- PR: `CI` ejecuta lint/tests/build/smoke anteriores, regresiones de despliegue y build de staging con aislamiento.
- Push a `develop`/`main`: `Deploy and validate Firebase Hosting` materializa la configuración, construye, publica el canal live del proyecto correspondiente y espera el SHA exacto en `/version.json`.
- Push con cambios relevantes para Render (`backend/**`, `render.yaml` o las versiones de Node) a `develop`/`main`: `Validate Render deploy` espera el mismo SHA en la API y ejecuta la validación autenticada de Healthsites. Render tiene `backend/` como Root Directory y no autodespliega commits exclusivamente de frontend o documentación; esos commits tampoco deben exigir un SHA nuevo a la API. `workflow_dispatch` queda disponible para un despliegue manual ya iniciado.

## Rollback — ensayar primero en staging

1. Guardar SHA actual, ID de deploy Render y versión Firebase Hosting en `docs/evidence/GI-19-rollback-staging.md`.
2. Render staging → **Events** → deploy estable anterior → **Rollback**.
3. GitHub Actions → **Validate staging rollback** → **Run workflow** → componente `render` y SHA completo destino. El job valida `/live`, `/ready` y Healthsites sin desplegar nada.
4. Firebase Console de staging → **Hosting** → release anterior → menú **Rollback**. Firebase Hosting no ofrece `firebase hosting:rollback` en la CLI.
5. GitHub Actions → **Validate staging rollback** → **Run workflow** → componente `hosting` y SHA completo destino. El job valida `/version.json`, el HTML y el login Firebase real sin desplegar nada.
6. Restaurar el release actual mediante redeploy y repetir ambos smokes.

Si el rollback es por código, usar un commit `git revert`; no reescribir historial ni ejecutar el ensayo en producción. GI-19 sólo puede cerrarse cuando queden registrados CI verde, URL/SHA del despliegue real de staging, Healthsites autenticado y rollback de Render y Hosting en staging.
