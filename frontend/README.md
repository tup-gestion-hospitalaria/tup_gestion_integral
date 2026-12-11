# Frontend — Gestión Integral Hospitalaria

Aplicación web y PWA desarrollada con Angular 21, Angular Material y TypeScript.

## Requisitos previos

- Node.js >= 22
- npm 11.11.0 (o compatible)

## Configuración inicial

Antes de ejecutar o compilar, materializar los archivos de configuración de Firebase desde los ejemplos:

```bash
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/app/firebase.example.ts src/app/firebase.ts
```

Completar `environment.ts` y `firebase.ts` con las credenciales del proyecto Firebase correspondiente y la URL del backend (`apiBaseUrl`).

## Ejecución local

```bash
npm install
npm start
```

El servidor de desarrollo inicia en `http://localhost:4201/`.

## Comandos principales

| Comando | Descripción |
| --- | --- |
| `npm start` | Inicia el servidor de desarrollo en el puerto `4201` |
| `npm run build` | Compila para producción y valida la configuración (`check-production-config.mjs`) |
| `npm run smoke` | Ejecuta smoke check sobre el build de producción |
| `npm test -- --watch=false` | Ejecuta pruebas unitarias con Vitest (sin requerir Firebase ni backend) |
| `npm run lint` | Ejecuta ESLint sobre el proyecto |
| `npm run format` | Formatea el código con Prettier |
| `npm run test:responsive` | Ejecuta verificación responsive (`tools/gi15-responsive.mjs`) |
| `npm run report:bundle` | Genera análisis de tamaño de bundle en `reports/bundle-analysis.html` |
| `npm run report:lighthouse` | Ejecuta build y auditoría Lighthouse CI |

## Despliegue

El artefacto generado en `frontend/dist/frontend/browser` se publica en Firebase Hosting según `firebase.json` en la raíz del repositorio. Ver [docs/DESPLIEGUE-Y-TROUBLESHOOTING.md](../docs/DESPLIEGUE-Y-TROUBLESHOOTING.md).

## Notas de producto / deuda técnica

- [Cambios sin guardar](docs/unsaved-changes.md) — Hoy solo en el formulario de profesional; guía para reutilizar el guard en otras fichas cuando se pida.
