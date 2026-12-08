# Comandos de Desarrollo y Pruebas

## Frontend (`frontend/`)

| Comando | Uso |
| --- | --- |
| `npm install` | Instala dependencias |
| `npm start` | Levanta servidor Angular en `http://localhost:4201` |
| `npm test -- --watch=false` | Ejecuta pruebas unitarias con Vitest (sin backend ni Firebase) |
| `npm run lint` | Ejecuta ESLint |
| `npm run format` | Formatea con Prettier |
| `npm run build` | Build de producción + validación `check-production-config.mjs` |
| `npm run smoke` | Smoke test del artefacto compilado |
| `npm run test:responsive` | Verificación responsive (`tools/gi15-responsive.mjs`) |
| `npm run report:bundle` | Análisis de bundle (`reports/bundle-analysis.html`) |
| `npm run report:lighthouse` | Auditoría Lighthouse CI |

## Backend (`backend/`)

| Comando | Uso |
| --- | --- |
| `npm install` | Instala dependencias |
| `npm run dev` | Levanta API con `--watch` en `http://localhost:3000` |
| `npm run dev:windows` | Igual que `dev` usando `--use-system-ca` en Windows |
| `npm start` | Inicia el servidor en modo producción |
| `npm run lint` | Ejecuta ESLint |
| `npm run build` | Verifica sintaxis (`scripts/check-syntax.mjs`) |
| `npm run smoke` | Smoke test de `/health` (`scripts/smoke-health.mjs`) |
| `npm test` | Ejecuta pruebas unitarias con `node --test` |
| `npm run test:integration` | Ejecuta pruebas de integración (requiere emuladores activos) |
| `npm run test:emulators` | Levanta Firebase Emulators (Auth + Firestore) y corre `test:integration` |
| `npm run test:emulators:windows` | Wrapper PowerShell para correr `test:emulators` en Windows |
| `npm run test:e2e` | Levanta Firebase Emulators y corre el recorrido crítico E2E (`test/e2e/critical-journey.test.js`) |
| `npm run test:e2e:windows` | Wrapper PowerShell para correr `test:e2e` en Windows |
| `npm run emulators:start` | Inicia Firebase Emulators en puertos `9099` (Auth), `8080` (Firestore) y `4000` (UI) |
| `npm run emulators:seed` | Carga datos iniciales en los emuladores |
| `npm run emulators:dev` | Inicia emuladores con UI, ejecuta seed y levanta el backend en modo watch |
| `npm run role:set -- <email> <admin\|administrative\|professional>` | Asigna el rol canónico en Firebase Auth y Firestore |

## Integración continua (CI)

Cada Pull Request ejecuta `.github/workflows/ci.yml`:
- **Backend:** `npm ci`, `npm audit --omit=dev --audit-level=high`, `npm run lint`, `npm test`, `npm run build`, `npm run smoke`.
- **Frontend:** materialización de `environment.ts` y `firebase.ts` desde ejemplos, `npm ci`, `npm run lint`, `npm test -- --watch=false`, `npm run build`, `npm run smoke`.
