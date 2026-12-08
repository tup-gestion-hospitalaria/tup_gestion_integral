# Gestión Integral Hospitalaria

Sistema para centralizar la gestión de pacientes y derivaciones de una institución de salud.

## Estado y alcance

El MVP incluye autenticación con Firebase Authentication, gestión de perfiles y roles, CRUD de pacientes, circuito de derivaciones con historial y consulta de centros de derivación externos para una única institución y sede.

## Plataformas de entrega

- Web responsive.
- PWA instalable.

Android mediante Capacitor y escritorio mediante Tauri se mantienen como prototipos técnicos y no forman parte de la entrega comprometida del MVP.

## Miembros del proyecto

- Lucas Lautaro Luciano
- Julian Tesoreiro
- Lautaro Esposito

## Tecnologías oficiales

- **Frontend:** Angular 21 y TypeScript.
- **Backend:** Node.js (>=22) y Express 5.
- **Autenticación:** Firebase Authentication (custom claims `role`: `user` | `admin`).
- **Base de datos:** Cloud Firestore.
- **Hosting web:** Firebase Hosting.
- **Hosting de API:** Render.
- **Control de versiones:** Git y GitHub (CI en `.github/workflows/ci.yml`).

## Ramas

- `main`: rama estable y de entrega.
- `develop`: rama de integración previa a `main`.

Las ramas de funcionalidad parten de `develop` y vuelven mediante un pull request revisado.

## Estructura del repositorio

- `frontend/`: aplicación Angular, PWA, pruebas unitarias (`*.spec.ts`) y scripts de verificación.
- `backend/`: API REST (`/api/v1`), acceso administrativo a Firebase, pruebas unitarias, integración con emuladores y E2E.
- `docs/`: documentación técnica, arquitectura, contrato OpenAPI, despliegue, troubleshooting y recuperación.
- `firebase.json`, `firestore.rules`, `firestore.indexes.json`: configuración de Firebase Hosting, reglas e índices de Firestore y emuladores.
- `render.yaml`: definición del servicio web de la API en Render.

## Inicio rápido local

Requiere **Node.js 24** (ver `.nvmrc` en la raíz del repo).

### 1. Backend

```bash
cd backend
cp .env.example .env
npm ci
npm run dev
```

La API queda disponible en `http://localhost:3000` (health check en `GET /health`).

### 2. Frontend

```bash
cd frontend
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/app/firebase.example.ts src/app/firebase.ts
npm ci
npm start
```

La aplicación queda disponible en `http://localhost:4201`.

## Pruebas principales

```bash
# Frontend (unitarias con Vitest, sin dependencias externas)
cd frontend && npm test -- --watch=false

# Backend (unitarias)
cd backend && npm test

# Backend (integración con Firebase Emulators)
cd backend && npm run test:emulators

# Backend (E2E recorrido crítico con Firebase Emulators)
cd backend && npm run test:e2e
```

## Documentación consolidada

- [Índice de documentación](docs/README.md)
- [Arquitectura, modelo Firestore, roles y variables](docs/ARQUITECTURA-Y-CONFIGURACION.md)
- [Contrato OpenAPI (`/api/v1`)](docs/openapi.v1.yaml)
- [Comandos de desarrollo y pruebas](docs/DESARROLLO-Y-PRUEBAS.md)
- [Despliegue, rollback y troubleshooting](docs/DESPLIEGUE-Y-TROUBLESHOOTING.md)
- [Backup y restauración](docs/BACKUP-Y-RESTAURACION.md)

## Gestión del proyecto

Se utiliza [Trello](https://trello.com/b/YHN2p26F/) con metodología Kanban.
