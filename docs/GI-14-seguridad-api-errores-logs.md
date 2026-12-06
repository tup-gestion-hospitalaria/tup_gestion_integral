# GI-14 — Endurecimiento de API, Seguridad, Errores y Observabilidad

Este documento detalla la arquitectura de seguridad, control de límites y observabilidad segura implementada en la API REST de Gestión Integral Hospitalaria en el marco de la tarjeta **GI-14**.

---

## 1. Restricción de CORS a Orígenes Permitidos

- **Middleware**: `backend/src/middleware/cors.js`.
- **Configuración**: Se define a través de la variable de entorno `CORS_ALLOWED_ORIGINS` (o el alias legado `CORS_ORIGIN`), soportando orígenes individuales o listas separadas por coma (ej. `http://localhost:4201,https://gestion-hospitalaria.web.app`).
- **Comportamiento**:
  - Si la solicitud no incluye encabezado `Origin` (ej. llamadas directas servidor a servidor o same-origin), se procesa con normalidad.
  - Sin una lista explícita, todo pedido cross-origin se rechaza. El valor `*` también se rechaza porque la API admite credenciales y no debe reflejar orígenes arbitrarios.
  - Si el `Origin` coincide exactamente con la lista permitida, la API responde con `Access-Control-Allow-Origin: <origin>`, `Vary: Origin`, `Access-Control-Allow-Credentials: true` y los métodos/headers autorizados.
  - Las solicitudes preflight `OPTIONS` válidas responden con HTTP `204 No Content`.
  - Si el origen **no está autorizado**, las solicitudes preflight y regulares son rechazadas con HTTP `403 Forbidden` (`{ "message": "Origen no permitido por política CORS." }`), impidiendo el acceso indebido desde navegadores.

---

## 2. Headers de Seguridad HTTP y Rate Limiting

### Headers de Seguridad
- **Middleware**: `backend/src/middleware/security-headers.js`.
- Se deshabilitó la cabecera `X-Powered-By` en Express para evitar el reconocimiento de tecnología.
- Encabezados inyectados en cada respuesta:
  - `X-Content-Type-Options: nosniff`: Previene ataques de tipo MIME sniffing.
  - `X-Frame-Options: DENY`: Previene ataques de Clickjacking impidiendo que la API sea embebida en `<frame>` o `<iframe>`.
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`: Exige navegación cifrada TLS/HTTPS.
  - `Referrer-Policy: strict-origin-when-cross-origin`: Protege la fuga de rutas internas en solicitudes externas.
  - `Content-Security-Policy: default-src 'none'; frame-ancestors 'none';`: Restringe la ejecución y anidación de contenido externo.
  - `Permissions-Policy: geolocation=(), camera=(), microphone=()`: Deshabilita accesos innecesarios a APIs del dispositivo.
  - `Cross-Origin-Opener-Policy: same-origin` y `Cross-Origin-Resource-Policy: cross-origin`.

### Rate Limiting
- **Middleware**: `backend/src/middleware/rate-limiter.js`.
- Implementado en memoria nativa sin dependencias pesadas externas.
- Controla solicitudes por IP con ventana deslizante (por defecto 15 minutos y 100 solicitudes), configurable vía `RATE_LIMIT_WINDOW_MS` y `RATE_LIMIT_MAX_REQUESTS`. Solo se aceptan enteros positivos; valores vacíos, negativos o inválidos vuelven a los límites seguros por defecto.
- `GET /health`, `GET /live` y `GET /ready` se resuelven antes del limitador. Render consulta `/ready` como `healthCheckPath`. No consumen cuota y continúan respondiendo según su contrato aunque una IP haya agotado el límite general. Conservan CORS, headers de seguridad, request ID y logging; el resto de la API mantiene el rate limiting sin excepciones.
- En Render se configura `TRUST_PROXY_HOPS=1`, correspondiente al único proxy de la plataforma. Fuera de ese entorno el valor por defecto es `0`: los encabezados `X-Forwarded-For` enviados directamente por un cliente no alteran la clave del limitador.
- Encabezados emitidos:
  - `RateLimit-Limit`: Cuota máxima por ventana.
  - `RateLimit-Remaining`: Solicitudes restantes.
  - `RateLimit-Reset`: Segundos hasta el restablecimiento de la cuota.
- Al superar la cuota:
  - Responde HTTP `429 Too Many Requests`.
  - Encabezado `Retry-After` con los segundos de espera.
  - Cuerpo: `{ "message": "Demasiadas solicitudes. Por favor intente nuevamente más tarde." }`.

---

## 3. Request ID y Logging Estructurado con Redacción de Datos Sensibles

### Request ID
- **Middleware**: `backend/src/middleware/request-id.js`.
- Cada petición entrante recibe un identificador único generado mediante `crypto.randomUUID()` de Node.js.
- Si el cliente envía un header `X-Request-Id` seguro (alfanumérico / guiones), se conserva y propaga para trazabilidad distribuida.
- Se inyecta en `request.id` y en el encabezado de respuesta `X-Request-Id`.

### Logging Estructurado y Redacción de PII/Secretos
- **Middleware**: `backend/src/middleware/logger.js`.
- Emite eventos en formato JSON estructurado:
  ```json
  {
    "timestamp": "2026-11-26T18:37:45.669Z",
    "level": "info",
    "message": "HTTP_REQUEST",
    "requestId": "fd9c8bf8-ea9d-4414-86cd-2c667da2773c",
    "method": "GET",
    "url": "/api/patients",
    "statusCode": 200,
    "durationMs": 7
  }
  ```
- **Redacción automática**:
  - Claves sensibles en headers, query params o payloads (`authorization`, `cookie`, `token`, `password`, `secret`, `apiKey`, `dni`, `documentNumber`, `phone`, `email`, `medicalRecord`) son reemplazadas por `[REDACTED]`.
  - Los valores sensibles también se eliminan de mensajes de texto libres, claves derivadas como `userEmail`, estructuras anidadas y objetos circulares. En los encabezados `Authorization: Bearer <token>`, el token se redacta automáticamente impidiendo su exposición en registros o consolas.
  - En las URLs, los parámetros de consulta sensibles son saneados antes de emitir el log.

---

## 4. Normalización de Respuestas de Error y Límites de Payload

- **Límite de Payload**:
  - Configurado en `8kb` (`express.json({ limit: '8kb' })`).
  - Solicitudes que superan este tamaño son capturadas y devuelven HTTP `413 Payload Too Large`:
    ```json
    { "message": "El cuerpo de la solicitud es demasiado grande." }
    ```
- **JSON Inválido**:
  - Los errores de sintaxis en el parseo del body devuelven HTTP `400 Bad Request`:
    ```json
    { "message": "JSON inválido." }
    ```
- **Errores Internos (500)**:
  - El manejador global de errores captura excepciones no controladas, las registra con el `requestId` correspondiente mediante `logger.error` y responde:
    ```json
    { "message": "Error interno del servidor." }
    ```
  - **Nunca** se filtran stack traces, consultas de base de datos o secretos en la respuesta HTTP hacia el cliente.

---

## 5. Revocación de Tokens y Permisos Críticos

- **Verificación con `checkRevoked`**:
  - En `start-server.js`, la verificación de tokens de Firebase utiliza `auth.verifyIdToken(token, true)`, forzando la validación del estado de revocación en tiempo real.
- **Middleware `authenticate`**:
  - Detecta tokens revocados (`auth/id-token-revoked`) y responde de forma unificada con HTTP `401 Unauthorized`:
    ```json
    {
      "code": "TOKEN_REVOKED",
      "message": "El token de autenticación ha sido revocado."
    }
    ```
- **Acciones Críticas**:
  - Al deshabilitar (`disabled`), rechazar (`rejected`) o cambiar el rol de un usuario en `/api/v1/users/:uid/status` o `/api/v1/users/:uid/role`, el backend invoca automáticamente `revokeRefreshTokens(targetUid)` para invalidar inmediatamente sus sesiones activas.

---

## 6. Estado de Dependencias y Excepciones

- **Superficie de Ataque Mínima**:
  - Las dependencias principales de producción se mantienen estrictamente en:
    - `express`: Framework HTTP.
    - `dotenv`: Carga de configuración de entorno.
    - `firebase-admin`: SDK administrativo de Firebase.
- **Implementación Nativa**:
  - Los middlewares de CORS, rate limiting, request ID, headers de seguridad y redacción de logs fueron construidos utilizando APIs nativas de Node.js 22+ (`node:crypto`, `node:url`, estructuras Map en memoria), sin incorporar paquetes de terceros innecesarios.
- **Auditoría**:
  - `npm audit --omit=dev` y `npm audit` se ejecutaron sobre el lockfile actualizado: ambas auditorías reportaron **0 vulnerabilidades**.
  - Se fijan versiones corregidas de dependencias transitivas compatibles mediante `overrides` cuando los paquetes ascendentes todavía permiten versiones vulnerables. La compatibilidad se valida con lint, pruebas unitarias, emuladores de integración, E2E, build y smoke.
  - El job obligatorio también audita el frontend. Se actualizaron sus dependencias transitivas vulnerables sin cambiar de versión mayor Angular; `npm audit` reportó **0 vulnerabilidades** y las 45 pruebas, lint, build y smoke continuaron en verde.
  - Firebase CLI todavía emite una advertencia deprecada de `url.parse()` desde `@apidevtools/json-schema-ref-parser`; no corresponde a una vulnerabilidad informada por `npm audit` y queda visible en la salida de las pruebas.
- **Pruebas Automatizadas**:
  - Toda la funcionalidad de GI-14 se encuentra respaldada por la suite automatizada en `backend/test/security-hardening.test.js` y pasa el 100% de los tests unitarios e integrados.
