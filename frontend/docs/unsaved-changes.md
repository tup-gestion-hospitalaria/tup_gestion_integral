# Cambios sin guardar (frontend)

## Estado actual

Solo está cableado en **profesionales** (alta y edición):

- Ruta: `profesionales/nuevo`, `profesionales/:id/editar` con `canDeactivate: [unsavedChangesGuard]` en `app.routes.ts`.
- Componente: `ProfessionalFormPage` implementa `HasUnsavedChanges`, compara snapshot (formulario + `availability`) y usa `UnsavedChangesDialogService`.
- Textos i18n: claves `COMMON.UNSAVED_CHANGES_*` en `public/i18n/es.json`.

## Piezas reutilizables

| Archivo | Rol |
| --- | --- |
| `src/app/core/has-unsaved-changes.ts` | Contrato del componente (`canDeactivate()`) |
| `src/app/core/guards/unsaved-changes.guard.ts` | Guard funcional |
| `src/app/shared/unsaved-changes-dialog.*` | Diálogo Guardar / Salir sin guardar / Cancelar |
| `src/app/shared/unsaved-changes-dialog.service.ts` | Apertura del diálogo |

## Recordatorio — futuras features / fixes

**No extender a otras pantallas hasta que se pida explícitamente.** Hoy el producto solo exige este comportamiento en el formulario de profesional.

Cuando se necesite en otra ficha (candidatos probables):

1. **Paciente** (`patient-form-page`) — Ya tiene conteo de cambios y snapshot del formulario, pero **no** guard ni popup al salir; hay que incluir cualquier estado fuera del `FormGroup` si aplica.
2. **Institución / configuración** — Formularios con horarios (`ScheduleEditor`) similares al profesional.
3. **Derivaciones, turnos, referidos** — Revisar si el flujo es “formulario largo” antes de añadir el guard.

### Checklist al activar en una pantalla nueva

1. Implementar `HasUnsavedChanges` en el componente del formulario.
2. Definir snapshot estable (form + datos mutables en hijos, p. ej. `availability`).
3. Tras guardado exitoso, actualizar snapshot **antes** de `router.navigate` para no re-disparar el guard.
4. Añadir `canDeactivate: [unsavedChangesGuard]` solo en las rutas de esa pantalla.
5. Opcional: `@HostListener('window:beforeunload')` si hay riesgo de cerrar pestaña con cambios.
6. Reutilizar `COMMON.UNSAVED_CHANGES_*` o claves de dominio si el mensaje debe ser distinto.

### Tests sugeridos (cuando se toque)

- Guard devuelve `true` sin cambios.
- Con cambios: cancelar bloquea navegación; descartar permite salir; guardar exitoso permite salir; guardar fallido mantiene en la página.