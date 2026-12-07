# Despliegue, Rollback y Troubleshooting

## 1. Despliegue

### Backend (Render)
La configuración del servicio está declarada en [`render.yaml`](../render.yaml):
- **Root directory:** `backend`
- **Build command:** `npm ci`
- **Start command:** `npm start`
- **Health check:** `GET /health`
- **Variables requeridas:** `CORS_ALLOWED_ORIGINS`, `HEALTHSITES_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (y opcionales de rate limit/cache/proxy ya definidas en `render.yaml`).

### Frontend y Reglas Firebase (Firebase Hosting + Firestore)
Desde la raíz del repositorio:

```bash
cd frontend
npm ci
npm run build
cd ..
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

## 2. Rollback

### Backend (Render)
1. Ingresar al dashboard de Render → servicio `gestion-hospitalaria-api` → pestaña **Deploys**.
2. Seleccionar el último deploy estable previo y ejecutar **Rollback to this deploy**.
3. Verificar `GET /health` y los logs del servicio.

### Frontend (Firebase Hosting)
1. Listar releases recientes o usar la consola de Firebase Hosting → **Release history**.
2. Seleccionar la versión anterior y elegir **Rollback**.
3. Si hubo cambios incompatibles en `firestore.rules` o `firestore.indexes.json`, revertir el commit correspondiente en `main` y ejecutar `firebase deploy --only firestore:rules,firestore:indexes`.

## 3. Troubleshooting frecuente

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `401 Unauthorized` en `/api/v1/*` | Token expirado, ausente o proyecto Firebase distinto entre front y back | Verificar `Authorization: Bearer <token>`, renovar sesión y confirmar que `FIREBASE_PROJECT_ID` coincide en frontend y backend. |
| `403 Forbidden` tras cambiar rol | El ID token del cliente aún tiene el claim anterior | Cerrar sesión y volver a iniciar, o forzar `getIdToken(true)` en el cliente. |
| Error CORS en navegador | `CORS_ALLOWED_ORIGINS` no incluye el origen del frontend | Agregar la URL exacta (sin barra final) en `CORS_ALLOWED_ORIGINS` del backend. |
| `unable to verify the first certificate` en Windows | Proxy/CA corporativa o sistema en Node | Usar `npm run dev:windows` o `npm run start:windows` (`--use-system-ca`). |
| Falla `test:emulators` en Windows | Puertos `8080`/`9099` ocupados o Java no disponible | Usar `npm run test:emulators:windows`, verificar Java instalado y liberar puertos. |
| Build frontend falla en `check-production-config.mjs` | Faltan `environment.ts` o `firebase.ts` o tienen placeholders | Copiar los `.example.ts` y completar valores reales antes de `npm run build`. |
