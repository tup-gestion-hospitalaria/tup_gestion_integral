# Evidencia — budgets CSS de derivaciones y ficha de paciente

Fecha: 2026-12-11

Base: `origin/develop` en `d8cdaf698da1cfb84a4ad2884be9714e2083b00b`

## Resultado

Se mantuvo sin cambios el budget `anyComponentStyle` (`4 kB` de advertencia y `8 kB` de error). Los estilos fundacionales compartidos por ambos flujos se consolidaron en `src/clinical-workflows.css`, siempre acotados por `.referral-flow-page` o `.patient-ficha-page`; cada hoja de componente conserva solamente sus reglas específicas.

| Recurso | Antes | Después | Reducción | Margen hasta 4 KiB |
| --- | ---: | ---: | ---: | ---: |
| `referral-flow.css` | 6502 B | 2008 B | 4494 B (69,1 %) | 2088 B |
| `patient-ficha.css` | 7981 B | 3762 B | 4219 B (52,9 %) | 334 B |

Los valores se obtuvieron de `dist/frontend/stats.json` en builds de producción de la base y de la rama. La medición inicial confirmó que el dato de la tarjeta para `patient-ficha.css` estaba desactualizado: el tamaño real era 7,98 kB, no 7,33 kB.

El CSS compartido aporta 8989 B al bundle global. Esto evita mantener dos copias de tipografías, estructura, controles, barras de acciones y reglas responsive. El bundle inicial pasó de 481,63 kB (136,80 kB estimados por transferencia) a 490,62 kB (138,61 kB por transferencia) y permanece por debajo del límite global de error de 500 kB, sin modificar ningún budget.

## Cambios

- Se centralizaron las dos declaraciones `@font-face` repetidas.
- Se reutilizaron estilos de estructura, encabezados, formularios, botones, barras fijas, foco visible y breakpoints.
- Se agruparon selectores equivalentes con `:is()` y se mantuvo el alcance por página para no afectar otros módulos.
- `referral-flow.css` conserva los detalles de estado, tarjetas y transiciones de derivaciones.
- `patient-ficha.css` conserva datepicker, validación, indicadores de cambios, foto, listado de derivaciones y mensajes propios de la ficha.

## Validaciones

| Validación | Resultado |
| --- | --- |
| Build producción (`npm run build` y `npm run report:stats`) | OK, sin advertencias; 490,62 kB / 138,61 kB transferidos |
| Build staging (`npm run build:staging`) | OK, sin advertencias; 490,67 kB / 138,69 kB transferidos |
| Lint (`npm run lint`) | OK |
| Tests unitarios (`npm test`) | 41 archivos, 172 tests OK |
| E2E (`npm run test:e2e`) | 8 tests OK |
| Regresión visual aislada | 4 capturas OK: ficha y derivación en 1440 × 1000 y 390 × 844 |

La regresión visual esperó el contenido y las fuentes, deshabilitó animaciones y ocultó el caret. Los PNG anteriores y posteriores resultaron idénticos byte a byte (mismo SHA-256) en las cuatro variantes, confirmando que no cambiaron diseño, responsive ni estados visibles.

## Compatibilidad

El PR GI-26 (#49) modifica la plantilla y lógica de detalle del paciente, pero no estas hojas CSS ni la configuración de estilos. `git merge-tree --write-tree` contra su cabeza `3888e5c318102521a04333bd1e69baf9d537c55b` finalizó sin conflictos y sin modificar ninguna rama.
