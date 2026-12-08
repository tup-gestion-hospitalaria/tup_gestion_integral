# Evidencia GI-19 — despliegue y rollback de staging

Estado actual: **despliegue real validado; ensayo de rollback pendiente**.

No incluir tokens, contraseñas ni service accounts en esta evidencia. La aprobación final sigue bloqueada hasta ejecutar y restaurar ambos rollbacks en staging.

| Campo                                        | Valor                                                                                                           |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Fecha y responsable                          | 2026-12-08, validación GI-19                                                                                    |
| SHA esperado en la rama temporal `19-deploy` | `a78d17df8311634d976a021d1289c6a536404e2e`                                                                      |
| URL Render staging                           | `https://gestion-hospitalaria-api-staging-0dpl.onrender.com`                                                    |
| ID deploy Render inicial                     | Pendiente                                                                                                       |
| `/live` SHA/branch/appEnv                    | HTTP 200; `a78d17df8311634d976a021d1289c6a536404e2e`; `19-deploy`; `staging`                                    |
| `/ready` HTTP/SHA                            | HTTP 200; `a78d17df8311634d976a021d1289c6a536404e2e`                                                            |
| Healthsites autenticado HTTP/cantidad        | HTTP 200; array validado; 300 registros; Actions run `47998381668`, artefacto `16139754389`                     |
| URL Firebase Hosting staging                 | `https://tup-gestion-integral-staging.web.app`                                                                  |
| `/version.json` SHA/appEnv                   | `a78d17df8311634d976a021d1289c6a536404e2e`; `staging`; login Firebase real pendiente de la corrección del smoke |

## Ensayo de rollback

| Paso                                  | Resultado/evidencia |
| ------------------------------------- | ------------------- |
| Render: release origen y destino      | Pendiente           |
| Render: smoke exacto tras rollback    | Pendiente           |
| Hosting: release origen y destino     | Pendiente           |
| Hosting: smoke exacto tras rollback   | Pendiente           |
| Tiempo de recuperación                | Pendiente           |
| Redeploy del SHA actual y smoke final | Pendiente           |

Resultado final: **no aprobado todavía**.
