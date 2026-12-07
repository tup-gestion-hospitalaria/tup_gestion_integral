# GI-19 — Despliegue reproducible, validado y recuperable

> Documento inicial conservado como antecedente. El procedimiento vigente y el
> estado real de aislamiento están en [GI-19-runbook.md](GI-19-runbook.md).

Este documento describe cómo se despliega la API en Render, cómo se separan las configuraciones por entorno y cómo validar o revertir un despliegue. Corresponde a la tarjeta **GI-19**.

---

## Estado de entornos (decisión)

| Capa | Desarrollo | Staging (config) | Producción |
| --- | --- | --- | --- |
| **Render** | Local `npm run dev` | No hay servicio dedicado | Un servicio: `gestion-hospitalaria-api` (`render.yaml`) |
| **Firebase** | Emuladores (`demo-tup-gestion-integral`) | **Mismo proyecto** que producción (`tup-gestion-integral`) | `tup-gestion-integral` |
| **Frontend Hosting** | `ng serve` | Build `npm run build:staging` (no canal publicado por defecto) | `firebase deploy --only hosting` |

**Importante:** hasta que exista un segundo proyecto Firebase y un segundo servicio Render, un build “staging” **comparte Auth, Firestore y Hosting de producción**. Puede leer o escribir datos reales. Staging en GI-19 es separación de **configuración versionada** (`APP_ENV`, `environment.staging.ts`, catálogo de secretos), no un stack aislado.

### Camino a dos entornos totalmente separados

No forma parte de GI-19; el repo ya deja ganchos (`APP_ENV`, `environment.staging.ts`, smoke por `BASE_URL`, `/ready`).

| Pieza | Trabajo | Esfuerzo |
| --- | --- | --- |
| Render | Segundo servicio en `render.yaml` (`branch: develop`, `APP_ENV=staging`, secretos propios en el dashboard) | Bajo |
| Firebase | Proyecto nuevo, reglas, índices, service account, alias en `.firebaserc` | Medio (consola) |
| Frontend | URLs y `firebaseConfig` en `environment.staging.ts` | Bajo |
| CORS | Origen del Hosting staging en `CORS_ALLOWED_ORIGINS` del API staging | Bajo |
| Smoke | Segunda URL (`STAGING_API_URL`) y job en `develop` | Bajo |

---

## Node.js y dependencias

- Versión fijada: **Node 24** (`.nvmrc`, `.node-version`, `engines` en `backend/` y `frontend/`, CI y `NODE_VERSION` en Render).
- Instalación en build y CI: **`npm ci`** (requiere `package-lock.json` actualizado).
- Local:

```bash
cd backend && npm ci && npm run dev
cd frontend && npm ci && npm start
```

---

## Blueprint Render (`render.yaml`)

- `rootDir: backend`
- `buildCommand: npm ci`
- `startCommand: npm start`
- `healthCheckPath: /ready`

Variables versionadas en el Blueprint (no secretas):

| Variable | Valor en prod |
| --- | --- |
| `NODE_VERSION` | `24` |
| `NODE_ENV` | `production` |
| `APP_ENV` | `production` |
| `TRUST_PROXY_HOPS` | `1` |
| `RATE_LIMIT_*`, `HEALTHSITES_SOURCE_URL`, `HEALTHSITES_TIMEOUT_MS`, etc. | Ver `render.yaml` |

Secretos (`sync: false` — cargar en el dashboard de Render, **sin valores en git**):

| Variable | Uso | Dev | Staging (config) | Prod |
| --- | --- | --- | --- | --- |
| `FIREBASE_PROJECT_ID` | Admin SDK | Emulador / `.env` | Catálogo | Dashboard Render |
| `FIREBASE_CLIENT_EMAIL` | Admin SDK | `.env` | Catálogo | Dashboard Render |
| `FIREBASE_PRIVATE_KEY` | Admin SDK (PEM, `\n` escapados) | `.env` | Catálogo | Dashboard Render |
| `HEALTHSITES_API_KEY` | Proxy Healthsites | `.env` | Catálogo | Dashboard Render |
| `HEALTHSITES_SOURCE_URL` | URL del proveedor (API v3 `/facilities/`). Valor en `render.yaml`: `https://healthsites.io/api/v3/facilities/`. **No** usar `api.healthsites.io` (NXDOMAIN). | Opcional (default en código) | Igual que prod | Blueprint `render.yaml` |
| `CORS_ALLOWED_ORIGINS` | Orígenes del frontend | `http://localhost:4201` | Mismo que prod hoy | URL de Firebase Hosting |

Plantillas locales: [backend/.env.example](../backend/.env.example). Copiar a `backend/.env` (gitignored).

---

## Health checks

| Ruta | Tipo | Respuesta |
| --- | --- | --- |
| `GET /live` | Liveness | `200` `{ "status": "ok" }` |
| `GET /health` | Liveness (alias) | Igual que `/live` |
| `GET /ready` | Readiness (Firestore) | `200` `{ "status": "ok" }` o `503` `{ "status": "unavailable" }` |

`/ready` no consulta Healthsites: una caída del proveedor externo no debe sacar la instancia del balanceo.

---

## Smoke tests

| Cuándo | Comando |
| --- | --- |
| CI por PR (in-process) | `npm run smoke` en `backend/` y `frontend/` |
| Post-deploy (`main`) | Workflow [.github/workflows/deploy-smoke.yml](../.github/workflows/deploy-smoke.yml): `npm run smoke:deploy` contra la URL pública |
| Manual | `BASE_URL=https://tup-gestion-integral.onrender.com npm run smoke:deploy` en `backend/` |

Variable opcional de repositorio en GitHub: `PRODUCTION_API_URL` (si el hostname de Render cambia).

---

## Frontend: builds

| Entorno | Comando | Environment file |
| --- | --- | --- |
| Producción | `npm run build` | `environment.ts` (desde `environment.example.ts`, gitignored) |
| Staging (config) | `npm run build:staging` | `environment.staging.ts` |
| Desarrollo | `ng serve` | `environment.development.ts` |

Hosting: desde la raíz del repo, con Firebase CLI autenticado:

```bash
cd frontend && npm ci && npm run build
cd .. && firebase deploy --only hosting
```

---

## Rollback

### API (Render)

1. Render Dashboard → servicio `gestion-hospitalaria-api` → **Events** / deploys.
2. Elegir el deploy anterior estable → **Rollback** (o redeploy del commit previo).
3. Esperar que `/ready` responda `200` y que el workflow **Deploy smoke** en `main` quede verde (o ejecutar `npm run smoke:deploy` manualmente).

### Frontend (Firebase Hosting)

Usar Firebase Console → Hosting → release anterior → **Rollback**. La CLI actual no
ofrece el comando `firebase hosting:rollback`.

### Código (git)

1. `git revert <commit-malo>` en `main` y push.
2. Render despliega el revert; el smoke post-deploy valida.

Plantilla de evidencia al ensayar: [docs/evidence/GI-19-rollback.md](evidence/GI-19-rollback.md).

**No hay auto-rollback:** un job rojo de smoke es la señal para actuar manualmente.

---

## Referencias

- [backend/README.md](../backend/README.md) — ejecución y endpoints
- [GI-14 — Seguridad API](GI-14-seguridad-api-errores-logs.md) — rate limit y CORS en health
- [GI-01 — Contrato API](GI-01-alcance-roles-firestore-api.md) — rutas públicas de infraestructura
