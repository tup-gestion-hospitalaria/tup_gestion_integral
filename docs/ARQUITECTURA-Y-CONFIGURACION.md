# Arquitectura, Modelo de Datos, Roles y Variables

## 1. Arquitectura general

```text
[ Navegador / PWA (Angular 21) ]
        │
        ├── Firebase Auth SDK (login email/password, Google, ID token)
        │
        └── HTTPS + Bearer <idToken> ──▶ [ Backend Express 5 (Render) ]
                                                │
                                                ├── Firebase Admin SDK (verificación de token, custom claims, Firestore)
                                                └── Healthsites.io API (proxy con caché y timeout)
```

- **Frontend:** SPA/PWA en Angular 21 alojada en **Firebase Hosting** (`frontend/dist/frontend/browser`).
- **Backend:** API REST Node.js (>=22) + Express 5 alojada en **Render** (`backend/src/server.js`), con health check en `GET /health`.
- **Autenticación y autorización:** Firebase Authentication emite ID tokens con custom claims (`role`: `admin` | `administrative` | `professional`). El backend valida token, estado y coincidencia con el rol persistido en cada request protegido. `user` queda aceptado sólo como legado con permisos de `professional`.
- **Base de datos:** Cloud Firestore con reglas de seguridad (`firestore.rules`) e índices (`firestore.indexes.json`).

## 2. Modelo Firestore y Roles

El modelo completo de colecciones (`users`, `patients`, `referrals`, `audit_logs` / historial) y la matriz de permisos por rol (`unauthenticated`, `user`, `admin`) se encuentran definidos en:

- [`GI-01-alcance-roles-firestore-api.md`](GI-01-alcance-roles-firestore-api.md)
- [`GI-12-matriz-permisos-emuladores.md`](GI-12-matriz-permisos-emuladores.md)

Resumen de roles:
- **`user`:** consulta pacientes activos, consulta centros externos, gestiona su propio perfil y crea/consulta/envía/cancela sus propias derivaciones.
- **`admin`:** administra usuarios (estado y rol), crea/edita/desactiva/restaura pacientes, gestiona todas las derivaciones (incluyendo aceptar, rechazar y completar) y consulta auditoría.

## 3. Variables de entorno

### Backend (`backend/.env`, basado en `backend/.env.example`)

| Variable | Descripción | Valor por defecto / Ejemplo |
| --- | --- | --- |
| `PORT` | Puerto HTTP del servidor Express | `3000` |
| `CORS_ALLOWED_ORIGINS` | Orígenes permitidos separados por coma | `http://localhost:4201` |
| `RATE_LIMIT_WINDOW_MS` | Ventana de rate limiting en ms | `900000` |
| `RATE_LIMIT_MAX_REQUESTS` | Máximo de requests por ventana | `100` |
| `TRUST_PROXY_HOPS` | Cantidad de proxies de confianza (`1` en Render, `0` local) | `0` |
| `PATIENTS_SOURCE_URL` | URL de seed/fuente externa de pacientes | `https://randomuser.me/api/?results=20&seed=gestion-hospitalaria` |
| `HEALTHSITES_API_KEY` | API key privada de Healthsites.io (solo backend) | `your-healthsites-api-key` |
| `HEALTHSITES_TIMEOUT_MS` | Timeout de consulta a Healthsites en ms | `5000` |
| `HEALTHSITES_CACHE_TTL_MS` | TTL de caché de Healthsites en ms | `300000` |
| `HEALTHSITES_PAGE_COUNT` | Páginas consultadas a Healthsites | `3` |
| `FIREBASE_PROJECT_ID` | ID del proyecto Firebase | `your-firebase-project-id` |
| `FIREBASE_CLIENT_EMAIL` | Email de la cuenta de servicio Firebase Admin | `firebase-adminsdk@...` |
| `FIREBASE_PRIVATE_KEY` | Clave privada PEM de Firebase Admin (`\n` escapados) | `"-----BEGIN PRIVATE KEY-----\n..."` |

### Frontend (`frontend/src/environments/environment.ts` y `frontend/src/app/firebase.ts`)

Materializar desde `environment.example.ts` y `firebase.example.ts`:
- `apiBaseUrl`: URL base del backend (ej. `http://localhost:3000` en local o URL de Render en producción).
- Configuración pública de Firebase Web SDK (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
