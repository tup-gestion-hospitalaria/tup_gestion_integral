# GI-15 — Evidencia de UX, accesibilidad y responsive

## Comportamiento implementado

- Los avisos y confirmaciones nativos fueron reemplazados por `AppToast` y `ConfirmDialog` compartidos, con regiones vivas, roles semánticos, foco inicial y restauración de foco.
- Login, registro, pacientes y derivaciones tienen labels asociados; los errores se anuncian con `role="alert"` y los estados de carga/vacío/error se unifican mediante `UiState`.
- El registro es un formulario real: se puede enviar con `Enter`, conserva validaciones y no depende del mouse.
- Los enlaces para saltar al contenido transfieren el foco explícitamente en login y layout. Las tarjetas de pacientes evitan controles interactivos anidados y exponen acciones independientes para abrir y derivar.
- La navegación lateral/móvil, formularios, fichas, derivaciones y centros de derivación incorporan reglas responsive; los enlaces externos se identifican y usan `noopener noreferrer`.
- El documento declara `lang="es"`, título y descripción. Los textos visibles y mensajes de error se obtienen del catálogo de traducciones y no exponen respuestas internas del backend.

## Pruebas reproducibles

Después de `npm run build`, ejecutar desde `frontend`:

```bash
npm run test:responsive
```

La prueba usa Chrome headless mediante el protocolo DevTools, sin agregar una dependencia de navegador. Se ejecuta también en CI y valida:

- Viewports `320x800`, `768x900` y `1280x800`.
- `scrollWidth === clientWidth` y ausencia de overflow horizontal.
- Labels de los campos de login y registro.
- Idioma, título y meta descripción.
- Navegación por teclado del skip link y transferencia de foco.
- Apertura del registro con teclado, foco inicial, envío por `Enter`, anuncio de error y restauración de foco al cerrar.

Resultado local del 5 de diciembre de 2026:

| Viewport | clientWidth | scrollWidth | Overflow | Campos login con label |
| --- | ---: | ---: | --- | ---: |
| 320x800 | 320 | 320 | No | 2/2 |
| 768x900 | 768 | 768 | No | 2/2 |
| 1280x800 | 1280 | 1280 | No | 2/2 |

El diálogo de registro se renderizó como `FORM`, con 5/5 campos asociados a labels. Las pruebas unitarias adicionales verifican el envío semántico del formulario y la configuración accesible del diálogo de confirmación.
