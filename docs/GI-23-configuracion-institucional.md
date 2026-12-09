# GI-23 — Configuración institucional

## Contrato canónico

- Colección única: `institutions/{id}`.
- Lectura: `GET /api/v1/institutions/me` para cuentas autenticadas y aprobadas.
- Escritura: `PATCH /api/v1/institutions/me`, exclusivamente para administradores.
- Pantalla única: `/institucion`.
- Horarios: `openingHours[]` con `dayOfWeek`, `startTime` y `endTime`.
- Contacto: `address`, `phone` y `email`, además de `name`.

El cliente Firestore no puede leer ni escribir `institutions`; todo acceso pasa por la
API y Admin SDK. GI-23 no incluye profesionales, especialidades, disponibilidades ni
turnos. Los módulos posteriores deben consumir este contrato sin crear otra colección,
otra pantalla ni otro endpoint institucional.

La pantalla `/institucion` está protegida por el guard de administrador. La API conserva
GET para cualquier cuenta autenticada y aprobada con institución asignada, mientras que
PATCH exige rol administrador.

## Compatibilidad y migración

Los documentos creados antes de GI-23 pueden no contener `address`, `phone` o `email`.
La API los normaliza como cadenas vacías, por lo que continúan siendo legibles sin una
migración destructiva. El formulario exige completar los tres campos antes de guardar;
el primer PATCH incorpora los valores al mismo documento existente.

No existe ni debe crearse `institutionSettings/default`. No se requiere borrar datos ni
ejecutar una migración automática. Antes de habilitar la pantalla en un entorno, se debe
inventariar `institutions` en ese entorno y completar los contactos faltantes mediante la
API administrativa. Esta verificación debe hacerse primero en emuladores o staging.

## Staging

`INSTITUTION_ID` debe apuntar a un documento del proyecto Firebase exclusivo de staging.
El backend valida que sea un ID simple de 1 a 128 caracteres alfanuméricos, guion o guion
bajo; las rutas y valores como `../prod` fallan al iniciar. El ID no es secreto, pero las
credenciales Firebase sí deben permanecer únicamente en el gestor de secretos del entorno.

La ausencia de `INSTITUTION_ID` deja deshabilitada únicamente la asociación automática
institucional; pacientes, derivaciones y las demás funciones existentes continúan
operativas. Si un usuario ya tiene una institución diferente a la del deployment, las
rutas institucionales responden 403 y nunca sobrescriben la asociación.

## Diferencias respecto de la implementación original de GI-23

- Se reemplaza `institutionSettings/default` por `institutions/{id}`.
- Se utiliza un único contrato GET/PATCH en `/api/v1/institutions/me`.
- Se utiliza `openingHours` como formato único de horarios.
- La pantalla canónica es `/institucion`; no se agrega una segunda pantalla.
- No se ejecutan migraciones automáticas ni se eliminan documentos preexistentes.
