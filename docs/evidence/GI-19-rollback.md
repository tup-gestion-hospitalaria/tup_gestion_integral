# Evidencia — ensayo de rollback (GI-19)

Completar al practicar rollback en un entorno no crítico (idealmente justo antes de cerrar GI-19).

| Campo | Valor |
| --- | --- |
| Fecha | |
| Ejecutado por | |
| Entorno | producción / otro |

## Estado antes del ensayo

| Ítem | Valor |
| --- | --- |
| Commit desplegado | |
| ID deploy Render (si aplica) | |
| `GET /ready` | status: |
| Smoke deploy manual | OK / falló |

## Acción de rollback

- [ ] Rollback en Render **o** revert en `main` **o** `firebase hosting:rollback`
- Método usado:
- Deploy/commit destino:

## Estado después

| Ítem | Valor |
| --- | --- |
| `GET /ready` | status: |
| `npm run smoke:deploy` | OK / falló |
| Workflow Deploy smoke | verde / rojo / N/A |

## Notas

_(tiempo hasta recuperación, incidencias, lecciones)_