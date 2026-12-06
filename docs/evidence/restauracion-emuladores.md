# Evidencia — restauración en emuladores (no productivo)

**Fecha del ensayo:** 2026-12-06  
**Entorno:** Firebase Emulators, proyecto `demo-tup-gestion-integral` únicamente.  
**Objetivo:** Validar export/import del CLI como procedimiento de backup/restauración local documentado en [operacion.md](../operacion.md).

## Comandos ejecutados

Desde `backend/` (tras `npm ci`):

### 1. Sembrar y exportar al salir

```bash
npx firebase emulators:exec \
  --config ../firebase.json \
  --project demo-tup-gestion-integral \
  --only auth,firestore \
  --export-on-exit=ci-reports/emulator-export \
  "npm run emulators:seed"
```

**Resultado:** `Fixtures cargados: 2 usuarios y 2 pacientes.` — export en `backend/ci-reports/emulator-export/` (gitignored).

### 2. Importar y verificar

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

**Resultado:** salida `restore-check: ok`.

## Criterios verificados

| Comprobación | Esperado | OK |
| --- | --- | --- |
| Paciente fixture | Documento `patients/patient-1` (Ana, DNI `30123456`) | Sí |
| Usuario fixture | `admin@example.test` en Auth emulator | Sí |

## Alcance no cubierto

- Backup ni restauración de Firestore **de producción** (`tup-gestion-integral`).
- Rollback de despliegue (Render / Hosting): ver [GI-19-rollback.md](GI-19-rollback.md) y [GI-19-despliegue.md](../GI-19-despliegue.md).

## Notas

Durante la corrida puede aparecer `MetadataLookupWarning` (lookup de metadatos GCP con red limitada); no impidió sembrar ni importar en emulador.