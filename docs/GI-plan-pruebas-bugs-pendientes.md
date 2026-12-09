# Plan de pruebas: bugs de negocio y contradicciones pendientes

Fecha de verificación: 2026-12-09. Base: `origin/develop` en `3c6bedc0694e3ae9068e168e0f034d025b0ab471`.

Este documento separa los defectos de negocio de las correcciones de infraestructura y cobertura de pruebas. Ninguno de los tres comportamientos se modifica en esta rama.

## B-01 — `PATCH /users/me` acepta `displayName` numérico

- Severidad: media (validación contractual e integridad de datos).
- Resultado esperado: `400` para un valor que no sea string.
- Resultado actual: `200`; `12345` se persiste como `"12345"`.
- Reproducción: autenticar una cuenta aprobada y enviar `PATCH /api/v1/users/me` con `Content-Type: application/json` y `{"displayName":12345}`.
- Causa raíz: `validateOwnProfileUpdate` y el handler convierten el valor mediante `String(displayName)` antes de validar/persistir.
- Solución propuesta: exigir `typeof displayName === 'string'` antes de aplicar `trim`, mantener el límite de 2–120 caracteres y agregar una regresión que espere `400` sin invocar `userStore.update`.

Los casos `displayName: "   "` y campos adicionales ya responden `400` en la versión actual de `develop`; no deben volver a las expectativas `200` de la implementación original.

## B-02 — registro con `photoURL` vacía

- Severidad: alta para el flujo de alta (bloquea un registro válido sin foto opcional).
- Resultado esperado: la cuenta se crea y el perfil omite la foto o usa un valor aceptado por Firebase.
- Resultado actual con Firebase Auth Emulator: `updateProfile(..., { photoURL: null })` rechaza el payload después de crear el usuario.
- Reproducción: abrir registro, completar nombre, correo y contraseña, dejar foto vacía y enviar contra el emulador.
- Causa raíz: `AuthService.registerWithEmail` transforma `''` en `null` y siempre incluye `photoURL` en `updateProfile`.
- Solución propuesta: construir el payload condicionalmente y omitir `photoURL` cuando está vacía; si `updateProfile` falla luego de crear la cuenta, definir una compensación o reanudación segura del alta.

El Playwright ejecutable conserva una URL de foto válida para comprobar el recorrido de cuenta pendiente. El caso sin foto queda marcado como pendiente, no redefinido como exitoso.

## B-03 — versión ausente: `400` versus `409`

- Severidad: media (contrato HTTP inconsistente).
- Requisito de la tarjeta: versión ausente o desactualizada responde `409`.
- Implementación vigente: ausencia/formato inválido responde `400`; una versión válida pero desactualizada responde `409`.
- OpenAPI vigente: documenta `200` para PUT/PATCH/DELETE/restore, pero no declara el parámetro/campo `version` ni respuestas `400` o `409`. Por eso no resuelve la contradicción.
- Reproducción: enviar `DELETE /api/v1/patients/{id}` sin `?version=` y comparar con un PATCH/DELETE que incluya una versión anterior a la actual.
- Causa raíz: las validaciones sintácticas (`validatePatientPayload`, `parseVersionQuery`) devuelven error de entrada antes de que `PatientService.assertVersion` pueda producir el conflicto optimista.
- Decisión requerida: elegir y versionar el contrato. Recomendación: conservar `400` para ausencia/tipo inválido y `409` para una versión entera positiva desactualizada, y explicitar ambos casos en OpenAPI. Si el requisito funcional prima, cambiar conjuntamente API, OpenAPI y clientes a `409` para ausencia.

Hasta esa decisión no se cambia la API ni se agrega una prueba que convierta uno de los contratos en definitivo.
