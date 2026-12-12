# Backup y Restauración

## 1. Alcance del respaldo

Los datos críticos del sistema residen en:
1. **Cloud Firestore:** colecciones `users`, `patients`, `referrals`, registros clínicos, metadatos de adjuntos y `clinicalAccessAudit`.
2. **Firebase Authentication:** cuentas de usuario, UIDs y custom claims (`role`).
3. **Configuración de proyecto:** `firestore.rules`, `firestore.indexes.json`, `render.yaml` y variables de entorno (almacenadas de forma segura fuera del repositorio).

## 2. Procedimiento de Backup

### Cloud Firestore (producción / staging)
```bash
gcloud firestore export gs://<BUCKET_RESPALDOS>/firestore/$(date +%Y%m%d-%H%M%S) \
  --project=<FIREBASE_PROJECT_ID>
```

### Firebase Authentication
```bash
firebase auth:export backups/auth-users.json --format=JSON --project=<FIREBASE_PROJECT_ID>
```

### Entorno local / Emuladores (para pruebas de restauración)
```bash
firebase emulators:export ./backups/emulator-snapshot --project demo-tup-gestion-integral
```

## 3. Procedimiento de Restauración

### Cloud Firestore
```bash
gcloud firestore import gs://<BUCKET_RESPALDOS>/firestore/<CARPETA_BACKUP> \
  --project=<FIREBASE_PROJECT_ID>
```

### Firebase Authentication
```bash
firebase auth:import backups/auth-users.json --project=<FIREBASE_PROJECT_ID>
```

### Entorno no productivo (Emuladores)
```bash
firebase emulators:start --config firebase.json --project demo-tup-gestion-integral --only auth,firestore --import=./backups/emulator-snapshot
```

## 4. Verificación de restauración en entorno no productivo

La restauración en entorno no productivo se valida mediante:
1. Arranque limpio de emuladores Auth + Firestore (`demo-tup-gestion-integral`).
2. Carga/importación de datos (`npm run emulators:seed` o `--import`) y ejecución de la suite de integración y E2E (`npm run test:emulators` / `npm run test:e2e`).
3. Verificación de integridad de usuarios, roles (`admin`/`administrative`/`professional` y `user` legado), pacientes y derivaciones tras la restauración.
