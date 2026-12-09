# Plan de pruebas: resolución de bugs de negocio y contrato

Fecha de verificación: 2026-12-09. Base: `origin/develop` en `3c6bedc0694e3ae9068e168e0f034d025b0ab471`.

Este documento registra por separado la resolución de los defectos de negocio y de la contradicción contractual aprobados para esta tarjeta.

## B-01 — `PATCH /users/me` acepta `displayName` numérico

- Estado: resuelto.
- Severidad: media (validación contractual e integridad de datos).
- Resultado esperado: `400` para un valor que no sea string.
- Resultado verificado: los valores numéricos, booleanos, nulos, arrays y objetos responden `400`; el perfil persistido permanece sin cambios.
- Reproducción: autenticar una cuenta aprobada y enviar `PATCH /api/v1/users/me` con `Content-Type: application/json` y `{"displayName":12345}`.
- Causa raíz: `validateOwnProfileUpdate` y el handler convierten el valor mediante `String(displayName)` antes de validar/persistir.
- Solución aplicada: se exige `typeof displayName === 'string'` antes de aplicar `trim`, se mantiene el límite de 2–120 caracteres y la regresión compara el perfil antes y después de todas las solicitudes inválidas.

Los casos `displayName: "   "` y campos adicionales ya responden `400` en la versión actual de `develop`; no deben volver a las expectativas `200` de la implementación original.

## B-02 — registro con `photoURL` vacía

- Estado: resuelto.
- Severidad: alta para el flujo de alta (bloquea un registro válido sin foto opcional).
- Resultado esperado: la cuenta se crea y el perfil omite la foto o usa un valor aceptado por Firebase.
- Resultado verificado: sin foto se omite `photoURL`; con una URL válida se envía normalizada.
- Reproducción: abrir registro, completar nombre, correo y contraseña, dejar foto vacía y enviar contra el emulador.
- Causa raíz: `AuthService.registerWithEmail` transforma `''` en `null` y siempre incluye `photoURL` en `updateProfile`.
- Solución aplicada: el payload omite `photoURL` cuando está vacía y, si el perfil falla luego de crear la cuenta, elimina el usuario incompleto, limpia el estado local y permite reintentar.

Playwright verifica contra Firebase Auth Emulator tanto el recorrido con una URL válida como el alta sin foto.

## B-03 — versión ausente: `400` versus `409`

- Estado: resuelto por decisión contractual aprobada.
- Severidad: media (contrato HTTP inconsistente).
- Decisión vigente: una versión obligatoria ausente, no entera o menor que uno responde `400`; una versión entera positiva válida pero desactualizada responde `409`.
- Alcance: PUT y PATCH reciben `version` en el cuerpo; DELETE la recibe como query; restore la recibe en el cuerpo.
- Reproducción: enviar `DELETE /api/v1/patients/{id}` sin `?version=` y comparar con un PATCH/DELETE que incluya una versión anterior a la actual.
- Causa raíz: las validaciones sintácticas (`validatePatientPayload`, `parseVersionQuery`) devuelven error de entrada antes de que `PatientService.assertVersion` pueda producir el conflicto optimista.
- Resolución: OpenAPI y las regresiones de PUT, PATCH, DELETE y restauración documentan y fijan ambos resultados sin convertir entradas inválidas en conflictos de estado.

Esta decisión reemplaza expresamente el criterio anterior de Trello que solicitaba `409` también ante una versión ausente. La tarjeta no se modifica en esta rama.
