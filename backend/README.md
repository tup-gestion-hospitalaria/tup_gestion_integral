# API REST - Gestión Hospitalaria

Backend Express de Gestión Integral Hospitalaria. Usa Firebase Authentication
para validar identidades y Cloud Firestore para persistir pacientes. El
arranque no carga datos externos: los datos locales se crean con un comando
explícito y reproducible.

El contrato versionado de la API (`/api/v1`) está publicado en [`docs/openapi.v1.yaml`](../docs/openapi.v1.yaml) y el detalle funcional en [`docs/GI-01-alcance-roles-firestore-api.md`](../docs/GI-01-alcance-roles-firestore-api.md). Las rutas `/api/*` se mantienen como alias de compatibilidad hacia `/api/v1/*`.

## Ejecutar

```bash
npm install
npm run dev
```

La API queda disponible en `http://localhost:3000`.

Copiar `.env.example` a `.env` y configurar, como mínimo, las credenciales de
Firebase y `HEALTHSITES_API_KEY`. La credencial de Healthsites es exclusiva del
backend y no debe incluirse en ningún archivo del frontend.

Cada despliegue corresponde a **una sola institución**. Definí `INSTITUTION_ID`
con el id del documento en Firestore (`institutions/{id}`). Si la variable está
ausente, pacientes y derivaciones siguen operativas; no se asocia institución
automáticamente. El documento debe crearse fuera de la aplicación (sin migraciones
automáticas). Al iniciar sesión, la API asocia esa institución a usuarios sin
`institutionId` cuando el despliegue está configurado.

El proxy consulta la API v3 documentada en [healthsites.io](https://healthsites.io/api/docs/).
Por defecto usa `HEALTHSITES_SOURCE_URL=https://healthsites.io/api/v3/facilities/`.
**No** usar el host `api.healthsites.io`: no existe en DNS y el catálogo responde
`502` (`HEALTHSITES_UNAVAILABLE`). En Render el valor correcto está fijado en
`render.yaml`; localmente puede omitirse si coincide con el default del código.

El proxy de Healthsites cancela cada consulta al proveedor después de
`HEALTHSITES_TIMEOUT_MS` (5 segundos por defecto) y conserva la respuesta
normalizada durante `HEALTHSITES_CACHE_TTL_MS` (5 minutos por defecto). También
se puede ajustar la cantidad de páginas con `HEALTHSITES_PAGE_COUNT`.

Los adjuntos clínicos usan Firebase Storage Emulator en desarrollo/CI y Supabase
Storage privado cuando `APP_ENV=staging`. Staging requiere `SUPABASE_URL`,
`SUPABASE_SECRET_KEY` y `SUPABASE_STORAGE_BUCKET` exclusivamente en el backend;
si falta alguna, el servidor falla cerrado. La API no genera URLs públicas ni
firmadas y mantiene la validación de tipo, firma y tamaño antes de subir archivos.

El acceso clínico se resuelve nuevamente en backend para cada operación. Los
plazos provisionales se configuran con `CLINICAL_ACCESS_BEFORE_CONFIRMED_HOURS`
(24 por defecto) y `CLINICAL_ACCESS_AFTER_ATTENDED_HOURS` (48 por defecto).
Cancelaciones, ausencias y vencimientos revocan el acceso inmediatamente. Los
eventos concedidos y denegados se persisten sin contenido clínico en
`clinicalAccessAudit`.

Las rutas bajo `/api/v1` (y su alias `/api`) requieren un ID token de Firebase en el encabezado:

```http
Authorization: Bearer <firebase-id-token>
```

Los usuarios con rol `user` pueden consultar pacientes. Las operaciones de
creación, modificación y eliminación requieren el rol `admin`.

Para asignar un rol desde un entorno administrativo configurado con las
credenciales de Firebase:

```bash
npm run role:set -- administrador@example.com admin
npm run role:set -- administrativo@example.com administrative
npm run role:set -- profesional@example.com professional
```

Después de cambiar el rol, la persona debe renovar su token o volver a iniciar
sesión para recibir el nuevo claim.

Si Windows informa `unable to verify the first certificate`, ejecutar con el
almacén de certificados del sistema:

```bash
npm run dev:windows
```

## Endpoints

| Método | Ruta | Acción |
| --- | --- | --- |
| GET | `/api/patients` | Listar con búsqueda, filtros y paginación (`user`, `admin`) |
| GET | `/api/patients/:id` | Obtener uno (`user`, `admin`) |
| POST | `/api/patients` | Crear (`admin`) |
| PUT | `/api/patients/:id` | Reemplazar completamente con `version` (`admin`) |
| PATCH | `/api/patients/:id` | Modificar parcialmente con `version` (`admin`) |
| DELETE | `/api/patients/:id?version=` | Baja lógica (`admin`) |
| POST | `/api/patients/:id/restore` | Restaurar baja con `{ "version" }` (`admin`) |
| GET | `/api/referrals` | Listar (`user`: propias o asignadas; `admin`: todas). Filtros `patientId`, `status` |
| GET | `/api/referrals/:id` | Obtener derivación con `history` |
| POST | `/api/referrals` | Crear borrador. Encabezado opcional `Idempotency-Key` |
| PATCH | `/api/referrals/:id` | Editar borrador |
| DELETE | `/api/referrals/:id` | Eliminar borrador |
| POST | `/api/referrals/:id/transitions` | Cambiar estado (`{ "to": "...", "rejectionReason"?: "..." }`) |
| GET | `/api/v1/healthsites` | Obtener centros normalizados (`user`, `admin`) |
| GET | `/api/healthsites` | Alias temporal de compatibilidad (`user`, `admin`) |
| GET | `/health` | Liveness (alias de `/live`) |
| GET | `/live` | Liveness del proceso |
| GET | `/ready` | Readiness (Firestore; usa Render `healthCheckPath`) |
| GET | `/api/v1/institutions/me` | Institución del usuario (aprobado con `institutionId`) |
| PATCH | `/api/v1/institutions/me` | Actualizar contacto, nombre y horarios (`admin`) |
| GET | `/api/v1/specialties` | Listar especialidades de la institución |
| POST | `/api/v1/specialties` | Crear especialidad (`admin`) |
| GET/PUT/PATCH/DELETE | `/api/v1/specialties/:id` | Consultar, reemplazar, modificar o desactivar (`admin` escribe) |
| GET | `/api/v1/professionals` | Listar profesionales (`q`, `specialtyId`, `active`, `page`, `limit`) |
| POST | `/api/v1/professionals` | Crear profesional (`admin`) |
| GET/PUT/PATCH/DELETE | `/api/v1/professionals/:id` | Consultar, reemplazar, modificar o desactivar (`admin` escribe) |
| PUT | `/api/v1/professionals/:id/availability` | Reemplazar disponibilidad horaria (`admin`) |
| GET/POST | `/api/v1/patients/:patientId/clinical-records` | Listar o crear historial (`professional` explícitamente relacionado) |
| GET | `/api/v1/patients/:patientId/clinical-records/:recordId` | Consultar registro clínico autorizado |
| POST | `/api/v1/patients/:patientId/clinical-records/:recordId/attachments` | Adjuntar PDF/JPG/PNG privado |
| GET | `/api/v1/patients/:patientId/clinical-records/:recordId/attachments/:attachmentId/{preview\|download}` | Vista previa o descarga autenticada |

El smoke `npm run smoke:clinical:staging` usa únicamente fixtures ficticios y
comprueba Supabase privado más Firestore real. Exige las guardas documentadas en
`docs/GI-26-historial-clinico.md` y nunca debe ejecutarse con un proyecto que no
sea staging.

Ejemplos completos para probar cada operación:

```bash
curl "http://localhost:3000/api/patients?page=1&limit=20&q=ana&sort=fullName&order=asc&active=true" \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN"

curl http://localhost:3000/api/patients/ID \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN"

curl -X POST http://localhost:3000/api/patients \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Ana","lastName":"Pérez","documentNumber":"30123456","birthDate":"15-03-1990","email":"ana@example.com","phone":"","contactPreference":"","contactHours":"","city":"La Plata","country":"Argentina","privateCare":false,"insuranceName":"OSDE","affiliateNumber":"123456","plan":"","picture":"https://example.com/ana.jpg","active":true}'

curl -X PUT http://localhost:3000/api/patients/ID \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Ana","lastName":"Gómez","documentNumber":"30123456","birthDate":"15-03-1990","email":"ana.gomez@example.com","phone":"","contactPreference":"","contactHours":"","city":"Berisso","country":"Argentina","privateCare":false,"insuranceName":"OSDE","affiliateNumber":"123456","plan":"","picture":"https://example.com/ana.jpg","active":false,"version":1}'

curl -X PATCH http://localhost:3000/api/patients/ID \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"active":false,"version":2}'

curl -X DELETE "http://localhost:3000/api/patients/ID?version=3" \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN"

curl -X POST http://localhost:3000/api/patients/ID/restore \
  -H "Authorization: Bearer $FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"version":4}'
```

## Pruebas

Las pruebas unitarias no necesitan servicios externos:

```bash
npm test
```

Las pruebas de integración levantan Firebase Authentication y Firestore
Emulator, cargan fixtures deterministas, prueban el store, el arranque de la
API, los permisos, el aislamiento entre usuarios y las reglas, y apagan los
emuladores al terminar. La matriz de resultados está en
[`docs/GI-12-matriz-permisos-emuladores.md`](../docs/GI-12-matriz-permisos-emuladores.md):

En Windows, con JDK 21 o superior instalado, ejecutar:

```powershell
npm run test:emulators:windows
```

En otros sistemas, ejecutar:

```bash
npm run test:emulators
```

El comando usa siempre el proyecto local `demo-tup-gestion-integral`. El script
de fixtures además rechaza ejecutarse si no detecta ambos emuladores, por lo que
no puede borrar ni sembrar datos de producción.

El recorrido E2E crítico de GI-13 se ejecuta por separado con los mismos
emuladores y usuarios/pacientes deterministas:

```bash
npm run test:e2e
```

La prueba autentica usuarios autorizados, crea/edita/consulta pacientes,
persiste y vuelve a leer una derivación, valida respuestas 401/403 y simula la
caída y recuperación de Healthsites sin hacer solicitudes al proveedor real.
Guarda el detalle en `ci-reports/e2e-evidence.json`; el job de integración de
CI publica ese archivo junto con los logs. En Windows, con JDK 21 o superior,
ejecutar `npm run test:e2e:windows`.

Para desarrollo interactivo, este comando levanta los emuladores, carga los
fixtures y arranca el backend (la UI queda en `http://127.0.0.1:4000`):

```bash
npm run emulators:dev
```

También se pueden dejar los emuladores activos y volver a cargar los fixtures
manualmente, desde otra terminal:

```bash
npm run emulators:start
npm run emulators:seed
```

Firebase Emulator requiere JDK 21 o superior. Las credenciales de Google o
Firebase no son necesarias para estos comandos locales.

## Hosting en Render

El archivo `render.yaml` de la raíz define el servicio (`npm ci`, Node 24,
`healthCheckPath: /ready`). Tras conectar el Blueprint en Render, configurar en el
dashboard las variables marcadas `sync: false` (`FIREBASE_*`, `HEALTHSITES_API_KEY`,
`CORS_ALLOWED_ORIGINS` y, sólo en staging, `SUPABASE_*`). Sin esas credenciales,
`/ready` puede responder `503`.

Cuando Render entregue la URL pública, alinear `backendApiUrl` en el environment
del frontend con `<URL-DE-RENDER>/api`.

Decisiones de entornos, secretos, smoke post-deploy y rollback:
[`docs/GI-19-despliegue.md`](../docs/GI-19-despliegue.md).
