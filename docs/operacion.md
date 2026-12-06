# Operación — instalación, pruebas, despliegue y recuperación

Guía única para que una persona nueva pueda trabajar con la **versión final** del MVP sin depender de conocimiento oral del equipo. Los contratos de alcance y API siguen en [GI-01](GI-01-alcance-roles-firestore-api.md).

| Recurso | Ubicación |
| --- | --- |
| Contrato funcional y modelo Firestore | [GI-01](GI-01-alcance-roles-firestore-api.md) |
| OpenAPI implementado (`/api/v1`) | [openapi/v1.yaml](openapi/v1.yaml) |
| Matriz de permisos en emuladores | [GI-12](GI-12-matriz-permisos-emuladores.md) |
| Seguridad, errores y logs | [GI-14](GI-14-seguridad-api-errores-logs.md) |
| Despliegue, smoke y rollback de releases | [GI-19](GI-19-despliegue.md) |
| E2E crítico (GI-13) | `backend/npm run test:e2e` |

## Arquitectura

```mermaid
flowchart LR
  browser[Angular_Hosting_o_local_4201]
  api[Express_Render_o_local_3000]
  auth[Firebase_Auth]
  db[Cloud_Firestore]
  healthsites[Healthsites_API_v3]
  browser --> auth
  browser --> api
  api --> auth
  api --> db
  api --> healthsites
```

- **Frontend:** Angular en Firebase Hosting (`tup-gestion-integral`). Desarrollo: `http://localhost:4201`.
- **API:** Express en Render (`https://tup-gestion-integral.onrender.com`) o local `http://localhost:3000`.
- **Identidad:** Firebase Authentication (ID token Bearer en `/api/v1/*`).
- **Datos:** Cloud Firestore. Desarrollo y pruebas usan emuladores con proyecto `demo-tup-gestion-integral` únicamente.

### Roles y datos (resumen)

Detalle completo en GI-01 §3 y §4.

| Rol | Permisos principales |
| --- | --- |
| `user` | Leer pacientes; CRUD de derivaciones propias (borrador); transiciones según reglas |
| `admin` | Todo lo anterior; crear/editar/baja lógica de pacientes; gestión de usuarios |

Colecciones MVP: `users`, `patients`, `referrals` (+ subcolecciones de eventos según implementación). `auditLogs` está en el contrato GI-01 pero **no** tiene endpoint implementado.

## Prerrequisitos

| Herramienta | Versión / nota |
| --- | --- |
| Node.js | **24** (`.nvmrc`, `.node-version`) |
| npm | **11** en frontend (`packageManager`); usar `npm ci` |
| JDK | **21+** para Firebase Emulator (pruebas de integración y E2E) |
| Firebase CLI | Incluido en `backend` como `firebase-tools` (`npx firebase` desde `backend/`) |

Opcional: cuenta de Google para `firebase deploy` y credenciales de servicio para API contra Firestore real (producción o `.env` local sin emuladores).

## URLs y proyectos

| Entorno | Valor |
| --- | --- |
| API producción | `https://tup-gestion-integral.onrender.com` |
| Base API versionada (frontend prod) | `https://tup-gestion-integral.onrender.com/api` + rutas `/v1/...` en el cliente |
| Contrato OpenAPI | prefijo `/api/v1` sobre el host del API |
| Firebase proyecto real | `tup-gestion-integral` |
| Emuladores (obligatorio en tests) | `demo-tup-gestion-integral` |
| Emulator UI | `http://127.0.0.1:4000` |
| Auth emulator | `127.0.0.1:9099` |
| Firestore emulator | `127.0.0.1:8080` |
| Healthsites (backend) | `https://healthsites.io/api/v3/facilities/` — no usar `api.healthsites.io` |

Las rutas bajo `/api/v1` son el contrato documentado. El prefijo `/api` sin `v1` sigue montado como alias de compatibilidad; no usarlo en integraciones nuevas.

## Variables de entorno

### Backend (`backend/.env`)

Plantilla: [backend/.env.example](../backend/.env.example). Copiar a `.env` (gitignored).

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto HTTP (default `3000`) |
| `APP_ENV` | `development` \| `staging` \| `production` (observabilidad) |
| `NODE_ENV` | En Render: `production` |
| `CORS_ALLOWED_ORIGINS` | Orígenes del frontend; local: `http://localhost:4201` |
| `TRUST_PROXY_HOPS` | `0` local; `1` en Render |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS` | Límite de peticiones (GI-14) |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Admin SDK (Render: dashboard, `sync: false`) |
| `HEALTHSITES_API_KEY` | Proxy de centros (secreto) |
| `HEALTHSITES_SOURCE_URL` | URL v3 del proveedor |
| `HEALTHSITES_TIMEOUT_MS`, `HEALTHSITES_CACHE_TTL_MS`, `HEALTHSITES_PAGE_COUNT` | Comportamiento del proxy |

Emuladores (los define `firebase emulators:exec`, no hace falta en `.env` para tests): `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `GCLOUD_PROJECT=demo-tup-gestion-integral`.

`PATIENTS_SOURCE_URL` aparece en `.env.example` por legado; **el servidor actual no la lee**. No es requisito de instalación.

### Frontend

| Archivo | Uso |
| --- | --- |
| `src/environments/environment.ts` | Producción (desde `environment.example.ts`) |
| `src/environments/environment.development.ts` | `ng serve` |
| `src/environments/environment.staging.ts` | `npm run build:staging` |
| `src/app/firebase.ts` | SDK web (desde `firebase.example.ts`) |

## Instalación desde cero

```bash
git clone <url-del-repo>
cd tup_gestion_integral

# Backend
cd backend
npm ci
cp .env.example .env
# Completar FIREBASE_* y HEALTHSITES_API_KEY si se usa Firestore/Healthsites reales

# Frontend (otra terminal)
cd ../frontend
npm ci
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/app/firebase.example.ts src/app/firebase.ts
```

## Desarrollo local

Terminal 1 — API con emuladores y fixtures (recomendado):

```bash
cd backend
npm run emulators:dev
```

Terminal 2 — frontend:

```bash
cd frontend
npm start
```

Solo API contra `.env` de producción/emuladores manuales:

```bash
cd backend
npm run dev
```

Windows (error de certificados TLS): `npm run dev:windows`.

## Comandos de prueba y calidad

Ejecutar desde la carpeta indicada. En CI: [.github/workflows/ci.yml](../.github/workflows/ci.yml).

### Backend (`cd backend`)

| Comando | Qué hace |
| --- | --- |
| `npm test` | Unitarias (sin emuladores) |
| `npm run test:emulators` | Integración Auth + Firestore + reglas ([GI-12](GI-12-matriz-permisos-emuladores.md)) |
| `npm run test:e2e` | Recorrido crítico **GI-13**; evidencia en `ci-reports/e2e-evidence.json` |
| `npm run lint` | ESLint |
| `npm run build` | Chequeo de sintaxis |
| `npm run smoke` | `GET /health` in-process |
| `npm run smoke:deploy` | `GET /live` y `GET /ready` contra `BASE_URL` (producción) |
| `npm run emulators:seed` | Fixtures en emuladores (solo `demo-*`) |
| `npm run role:set -- email@dominio role` | Claim `user` o `admin` |
| `npm run test:emulators:windows` / `test:e2e:windows` | Variantes PowerShell |

### Frontend (`cd frontend`)

| Comando | Qué hace |
| --- | --- |
| `npm test -- --watch=false` | Unitarias |
| `npm run test:responsive` | GI-15 |
| `npm run lint` | Angular ESLint |
| `npm run build` + `npm run smoke` | Build producción y verificación de `index.html` |

## Health checks (diagnóstico rápido)

| Ruta | Significado |
| --- | --- |
| `GET /live` | Proceso vivo |
| `GET /health` | Igual que `/live` |
| `GET /ready` | Firestore alcanzable; Render usa esta ruta. `503` si fallan credenciales o red |

Post-deploy: ver [GI-19](GI-19-despliegue.md) (`deploy-smoke.yml`, `npm run smoke:deploy`).

## Despliegue y rollback

Seguir **[GI-19 — Despliegue](GI-19-despliegue.md)** (Render Blueprint, secretos, Hosting, smoke en `main`, rollback manual).

Resumen:

- API: `render.yaml` → `npm ci`, `npm start`, `healthCheckPath: /ready`.
- Frontend: `cd frontend && npm ci && npm run build` → `firebase deploy --only hosting`.
- Rollback API: dashboard Render; rollback Hosting: `firebase hosting:rollback`; código: `git revert` + push.

**No hay auto-rollback** si falla el smoke: hay que actuar manualmente.

## Backup y restauración de datos

### Distinción importante

| Acción | Qué es |
| --- | --- |
| `POST /api/v1/patients/:id/restore` | Restaurar **baja lógica** de un paciente (dominio) |
| Rollback GI-19 | Volver a un **deploy** anterior (código/config), no restaurar Firestore |
| Backup Firestore | Copia de datos en Google Cloud; **no ensayada en producción** en este repo |

Hoy no hay segundo proyecto Firebase aislado (GI-19: staging comparte `tup-gestion-integral`). Por eso el **ensayo documentado** es solo con **emuladores**.

### Producción (referencia, sin ensayo en repo)

En [Google Cloud Console](https://console.cloud.google.com/) → Firestore → copias de seguridad programadas o exportación gestionada para el proyecto `tup-gestion-integral`. Documentar en runbooks internos quién puede restaurar y el RTO acordado con la institución.

### Ensayo local (emuladores) — procedimiento

Directorio de export (gitignored): `backend/ci-reports/emulator-export/`.

1. **Exportar tras sembrar** (desde `backend/`):

```bash
npm ci
npx firebase emulators:exec \
  --config ../firebase.json \
  --project demo-tup-gestion-integral \
  --only auth,firestore \
  --export-on-exit=ci-reports/emulator-export \
  "npm run emulators:seed"
```

2. **Importar y verificar** (misma carpeta de export):

```bash
npx firebase emulators:exec \
  --config ../firebase.json \
  --project demo-tup-gestion-integral \
  --only auth,firestore \
  --import=ci-reports/emulator-export \
  "node --input-type=module -e \"
import { db, auth } from './src/firebase.js';
const patient = await db.collection('patients').doc('patient-1').get();
if (!patient.exists) throw new Error('patient-1 missing');
const admin = await auth.getUserByEmail('admin@example.test');
if (!admin) throw new Error('admin user missing');
console.log('restore-check: ok');
\""
```

Criterio de éxito: existe el paciente `patient-1` (fixture Ana / `30123456`) y el usuario `admin@example.test`. Evidencia fechada: [evidence/restauracion-emuladores.md](evidence/restauracion-emuladores.md).

## Troubleshooting

| Síntoma | Causa probable | Acción |
| --- | --- | --- |
| CORS en local | Origen distinto de `4201` | Ajustar `CORS_ALLOWED_ORIGINS` o usar puerto 4201 |
| `503` en `/ready` | Sin credenciales Firebase en Render o `.env` | Configurar `FIREBASE_*` |
| Emulador: proyecto inseguro | `GCLOUD_PROJECT` ≠ `demo-tup-gestion-integral` | Usar scripts `npm run test:emulators` / `emulators:dev` |
| Healthsites `502` | URL incorrecta (`api.healthsites.io`) | `HEALTHSITES_SOURCE_URL=https://healthsites.io/api/v3/facilities/` |
| Windows TLS al iniciar API | Certificados del sistema | `npm run dev:windows` |
| Smoke post-deploy rojo | API caída o `/ready` fallando | Logs en Render; `BASE_URL=... npm run smoke:deploy` |
| Frontend sin API en dev | `backendApiUrl: '/api'` sin proxy | Levantar backend en `:3000` o URL completa de Render |
| `npm run test:e2e` falla | Sin JDK 21+ | Instalar JDK y reintentar |

## Índice de documentación

Ver [README de docs](README.md).