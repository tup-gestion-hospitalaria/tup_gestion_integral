# GI-22 — Gestión visual de usuarios, roles y perfil propio

## Objetivo

Completar en Angular la interfaz del contrato de usuarios ya disponible en `/api/v1/users`, de modo que cada persona pueda administrar sus datos visibles y los administradores puedan resolver el ciclo de acceso sin operar manualmente sobre Firebase o Firestore.

## Alcance implementado

### Perfil propio

- La pantalla **Configuración** muestra el nombre, correo, foto, estado y rol de la cuenta autenticada.
- El nombre visible y la URL de la foto se editan mediante `PATCH /api/v1/users/me`.
- El formulario valida nombre obligatorio de 2 a 120 caracteres y una URL `http` o `https` opcional.
- La foto se previsualiza antes de guardar y la respuesta del backend actualiza inmediatamente el perfil en memoria.
- El guardado expone estados de progreso, éxito y error sin bloquear el cierre de sesión.

### Administración de usuarios y roles

- La ruta lazy `/usuarios` está protegida con `adminAccountGuard` y sólo se muestra en la navegación de administradores aprobados.
- El panel resume usuarios totales, pendientes, aprobados y administradores.
- Se puede buscar por nombre, correo o UID y filtrar por estado y rol.
- Cada cuenta permite asignar los roles canónicos `admin`, `administrative` y `professional`, y cambiar el estado entre `pending`, `approved`, `rejected` y `disabled`.
- Al aprobar una cuenta sin rol se envía en la misma operación el rol seleccionado, evitando una cuenta aprobada sin permisos operativos.
- Todo cambio requiere confirmación accesible; las operaciones muestran progreso y avisos de éxito o error.
- La cuenta administrativa actual queda protegida en el listado para evitar una baja o pérdida accidental del propio rol. Su nombre y foto se administran desde Configuración.

### Roles del Estatuto y compatibilidad

La equivalencia usada por todo el sistema es directa y no depende de etiquetas de interfaz:

| Perfil del Estatuto | Valor canónico | Permisos operativos |
| --- | --- | --- |
| Administrador | `admin` | Usuarios, roles y estados; pacientes; derivaciones globales y transiciones administrativas |
| Personal administrativo | `administrative` | Lectura y gestión de pacientes; derivaciones propias; sin administración de usuarios |
| Profesional de salud | `professional` | Lectura de pacientes y gestión de derivaciones propias; sin escritura de pacientes ni administración de usuarios |

El acceso a información clínica es una excepción más restrictiva: sólo corresponde al `professional` aprobado y activo con relación asistencial vigente y dentro de la ventana temporal definida en [el anexo clínico del Estatuto](ESTATUTO-ANEXO-ACCESO-CLINICO.md). No se extiende a `admin`, `administrative` ni al rol legado `user`.

El valor histórico `user` se acepta únicamente al autenticar cuentas existentes y se evalúa con los mismos permisos restringidos que `professional`. No aparece entre los roles asignables y el backend rechaza nuevas asignaciones `user`. Esto evita elevar privilegios durante la migración: cada cuenta legado debe migrarse explícitamente a `administrative` o `professional` según corresponda.

El rol del ID token y el rol persistido en `users/{uid}` deben coincidir. Ante una diferencia, el backend responde `403 ROLE_CLAIM_MISMATCH`; un cambio administrativo actualiza el Custom Claim, revoca tokens y persiste el mismo rol. Las cuentas sin rol, pendientes, rechazadas o desactivadas no obtienen acceso operativo.

### Matriz de acceso

| Acción | `admin` | `administrative` | `professional` / `user` legado |
| --- | --- | --- | --- |
| Abrir `/usuarios` y administrar cuentas | Sí | No | No |
| Leer pacientes | Sí | Sí | Sí |
| Crear, editar, dar de baja o restaurar pacientes | Sí | Sí | No |
| Editar nombre y foto propios | Sí | Sí | Sí |
| Crear y gestionar derivaciones propias | Sí | Sí | Sí |
| Ver todas las derivaciones y ejecutar transiciones administrativas | Sí | No | No |

La autorización efectiva se aplica en el backend. Las reglas de Firestore niegan todo acceso directo del cliente para todos los roles.

### Experiencia y accesibilidad

- Hay estados explícitos de carga, error con reintento, lista vacía y filtros sin resultados.
- Los controles tienen etiquetas, foco visible heredado de Material, confirmaciones con `alertdialog` y mensajes anunciables.
- Las tarjetas y controles se reorganizan para tablet y móvil sin desplazamiento horizontal.
- Todos los textos nuevos están centralizados en `public/i18n/es.json`.

## Archivos principales

- `frontend/src/app/pages/users/*`: panel administrativo y pruebas.
- `frontend/src/app/pages/settings/*`: edición del perfil propio y pruebas.
- `frontend/src/app/services/user.service.ts`: integración HTTP de usuarios.
- `frontend/src/app/app.routes.ts`: ruta protegida `/usuarios`.
- `frontend/src/app/pages/layout/*`: acceso de navegación exclusivo para administradores.
- `backend/src/user-roles.js`: catálogo canónico, compatibilidad legado y comparación de permisos.
- `backend/src/middleware/authorize-user.js`: estado de cuenta, consistencia Claim/Firestore y autorización.
- `backend/test/integration/permissions-emulator.test.js`: matriz de permisos y protección contra escalamiento con emuladores.

## Verificación

- Suite unitaria Angular: incluye contrato HTTP, edición de perfil, filtros, contadores, aprobación con rol y recuperación ante errores.
- Lint y build de producción del frontend.
- La autorización efectiva continúa en el backend: ocultar controles o rutas en Angular no reemplaza el `403` de las rutas administrativas.
