# Gestión Integral Hospitalaria

Sistema para centralizar la gestión de pacientes y derivaciones de una institución de salud.

## Estado y alcance

El proyecto se encuentra en desarrollo como trabajo práctico de Programación. El MVP incluye autenticación, gestión de pacientes y el circuito básico de derivaciones para una única institución y sede.

La definición funcional y técnica se encuentra en [GI-01 — Alcance, roles y modelo Firestore](docs/GI-01-alcance-roles-firestore-api.md).

**Guía operativa (instalar, probar, desplegar, diagnosticar, recuperar):** [docs/operacion.md](docs/operacion.md).

**Contrato HTTP implementado:** [docs/openapi/v1.yaml](docs/openapi/v1.yaml) (`/api/v1`).

## Plataformas de entrega

- Web responsive.
- PWA instalable.

Android mediante Capacitor y escritorio mediante Tauri se mantienen como prototipos técnicos y no forman parte de la entrega comprometida del MVP.

## Miembros del proyecto

- Lucas Lautaro Luciano
- Julian Tesoreiro
- Lautaro Esposito

## Tecnologías oficiales

- Frontend: Angular y TypeScript.
- Backend: Node.js y Express.
- Autenticación: Firebase Authentication.
- Base de datos: Cloud Firestore.
- Hosting web: Firebase Hosting.
- Hosting de API: Render.
- Control de versiones: Git y GitHub.

## Ramas

- `main`: rama estable y de entrega.
- `develop`: rama de integración previa a `main`.

Las ramas de funcionalidad parten de `develop` y vuelven mediante un pull request revisado. La versión entregable debe quedar integrada en `main`.

## Estructura del repositorio

- `frontend/`: aplicación Angular, PWA, pruebas unitarias (`*.spec.ts`) y prototipos de empaquetado.
- `backend/`: API REST y acceso administrativo a Firebase.
- `docs/`: alcance, operación, OpenAPI y contratos por tarjeta (GI-*).

## Prerrequisitos

- **Node.js 24** (`.nvmrc` en la raíz).
- **JDK 21+** si se ejecutan emuladores Firebase o pruebas de integración/E2E del backend.
- Instalar dependencias con **`npm ci`** (requiere `package-lock.json` actualizado).

## Ejecución local

Frontend (`http://localhost:4201`):

```bash
cd frontend
npm ci
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/app/firebase.example.ts src/app/firebase.ts
npm start
```

Backend (`http://localhost:3000`), con emuladores y datos de prueba:

```bash
cd backend
npm ci
cp .env.example .env
npm run emulators:dev
```

Detalle de endpoints, variables y pruebas: [backend/README.md](backend/README.md) y [docs/operacion.md](docs/operacion.md).

## Pruebas

| Ámbito | Comando |
| --- | --- |
| Frontend unitarias | `cd frontend && npm ci && npm test -- --watch=false` |
| Backend unitarias | `cd backend && npm ci && npm test` |
| Integración + reglas (GI-12) | `cd backend && npm run test:emulators` |
| E2E crítico (GI-13) | `cd backend && npm run test:e2e` |
| Smoke API local | `cd backend && npm run smoke` |
| Smoke API producción | `cd backend && BASE_URL=https://tup-gestion-integral.onrender.com npm run smoke:deploy` |

CI ejecuta la misma matriz en [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Despliegue

[GI-19 — Despliegue reproducible, validado y recuperable](docs/GI-19-despliegue.md) (Render, Firebase Hosting, smoke en `main`, rollback).

## Gestión del proyecto

Se utiliza [Trello](https://trello.com/b/YHN2p26F/) con metodología Kanban.

Índice de documentación: [docs/README.md](docs/README.md).