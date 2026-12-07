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
- Cada cuenta permite cambiar el rol entre `user` y `admin`, y el estado entre `pending`, `approved`, `rejected` y `disabled`.
- Al aprobar una cuenta sin rol se envía en la misma operación el rol seleccionado, evitando una cuenta aprobada sin permisos operativos.
- Todo cambio requiere confirmación accesible; las operaciones muestran progreso y avisos de éxito o error.
- La cuenta administrativa actual queda protegida en el listado para evitar una baja o pérdida accidental del propio rol. Su nombre y foto se administran desde Configuración.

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

## Verificación

- Suite unitaria Angular: incluye contrato HTTP, edición de perfil, filtros, contadores, aprobación con rol y recuperación ante errores.
- Lint y build de producción del frontend.
- La autorización efectiva continúa en el backend: ocultar controles o rutas en Angular no reemplaza el `403` de las rutas administrativas.
