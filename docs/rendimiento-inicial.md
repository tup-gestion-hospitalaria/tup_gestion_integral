# Rendimiento del bundle inicial (GI)

**Responsable:** Julian Tesoreiro

**Revisión:** Lucas Lautaro Luciano
**Depende de:** GI-09, GI-11

## Criterio de cierre

- `npm run build` en `frontend/` no supera el presupuesto `initial` de 500 kB (sin advertencia ni error).
- Lighthouse sobre el build de producción (entrada `/index.html`, flujo hasta `/login`) mejora respecto de la línea base.

## Línea base (antes)

Comando: `npx ng build --configuration production` en `frontend/`.

| Métrica                        | Valor          |
| ------------------------------ | -------------- |
| **Initial total (raw)**        | 584,66 kB      |
| Advertencia presupuesto 500 kB | Sí (+84,66 kB) |

Comando: `npx --yes @lhci/cli@0.15.1 collect --numberOfRuns=5 --staticDistDir=./dist/frontend/browser`.

| Categoría             | Score |
| --------------------- | ----- |
| Performance (mediana) | 0,60  |
| Accessibility         | 1,00  |
| Best practices        | 1,00  |
| SEO                   | 1,00  |

Medianas de laboratorio: FCP 6.693,1 ms; LCP 7.068,4 ms; TBT 0 ms; CLS 0.

## Después de la optimización

Comando: `npm run build` en `frontend/` (misma configuración de producción).

| Métrica                        | Valor                 |
| ------------------------------ | --------------------- |
| **Initial total (raw)**        | 464,95 kB             |
| Advertencia presupuesto 500 kB | No                    |
| **Δ Initial**                  | −119,71 kB (−20,48 %) |

Comando: el mismo `collect` de cinco corridas sobre el `dist` post-build, con la misma versión y configuración.

| Categoría             | Antes | Después | Δ     |
| --------------------- | ----- | ------- | ----- |
| Performance (mediana) | 0,60  | 0,64    | +0,04 |
| Accessibility         | 1,00  | 1,00    | —     |
| Best practices        | 1,00  | 1,00    | —     |
| SEO                   | 1,00  | 1,00    | —     |

Medianas posteriores: FCP 5.399,7 ms (−19,32 %); LCP 6.166,8 ms (−12,75 %); TBT 0 ms; CLS 0. Las cinco muestras de cada estado están en [`docs/evidence`](evidence/).

## Cambios aplicados

### JavaScript del arranque

- **Firebase Auth:** inicialización con `import()` dinámico (`getFirebaseAuth`); deja de estar en el chunk `main`.
- **Sentry:** imports nombrados; se eliminó `TraceService` y el inicializador asociado (sin tracing en el bundle inicial).
- **Rutas:** ya usaban `loadComponent`; sin cambios estructurales.

### Tipografía

- Eliminación de Google Fonts en `index.html` (Roboto, Atkinson, Material Icons).
- **Inter** en WOFF2 latino (`inter-latin-wght-normal.woff2`, ~48 kB) en lugar del TTF (~855 kB), con `font-display: optional` para evitar saltos visuales.
- Tema Angular Material alineado a **Inter**.
- **Atkinson Hyperlegible** solo en chunks de ficha/derivación (WOFF2 local).

### Iconos e imágenes

- Íconos del login en SVG inline (sin fuente Material Icons).
- Eliminado `favicon.svg` (~1,9 MB); favicon PNG/ICO en `public/favicon/`.
- `foto-perfil.png` redimensionado a 160 px; avatares de lista con `loading="lazy"` y `decoding="async"`.

### CI / presupuestos

En [`frontend/angular.json`](../frontend/angular.json), presupuesto `initial`: `maximumWarning` y `maximumError` en **500 kB**. El job **Frontend** de [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) falla si el bundle inicial excede ese límite.

### Deuda técnica vigente

La validación focalizada del PR #53 midió **496,86 kB** para producción y **496,88 kB** para staging. El margen frente al límite de 500 kB es de aproximadamente **3,1 kB (0,6 %)**. El presupuesto no se modificó: cualquier nuevo import sin lazy loading puede hacer fallar el build.

Esta cercanía al límite queda registrada como deuda técnica. Antes de incorporar nuevas dependencias al arranque se debe ejecutar `npm run report:bundle`, revisar los chunks iniciales y priorizar carga diferida o eliminación de código compartido innecesario; no se debe aumentar el budget para ocultar el crecimiento.

## Cómo reproducir

```bash
cd frontend
npm ci
cp src/environments/environment.example.ts src/environments/environment.ts
cp src/app/firebase.example.ts src/app/firebase.ts
npm run build
npm run report:lighthouse
```

Los reportes HTML de Lighthouse se escriben en `frontend/reports/lighthouse/` (ignorados por git).
