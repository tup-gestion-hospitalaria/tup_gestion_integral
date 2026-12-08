# Evidencia GI-19 — despliegue y rollback de staging

Estado actual: **rollback de Render validado y restaurado; rollback de Hosting pendiente**.

No incluir tokens, contraseñas ni service accounts en esta evidencia. La aprobación final sigue bloqueada hasta ejecutar y restaurar ambos rollbacks en staging.

| Campo                                 | Valor                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Fecha y responsable                   | 2026-12-08, validación GI-19                                                                       |
| SHA Render validado                   | `a78d17df8311634d976a021d1289c6a536404e2e`                                                         |
| URL Render staging                    | `https://gestion-hospitalaria-api-staging-0dpl.onrender.com`                                       |
| ID deploy Render inicial              | No informado; SHA y ejecuciones de Actions registrados                                             |
| `/live` SHA/branch/appEnv             | HTTP 200; `a78d17df8311634d976a021d1289c6a536404e2e`; `19-deploy`; `staging`                       |
| `/ready` HTTP/SHA                     | HTTP 200; `a78d17df8311634d976a021d1289c6a536404e2e`                                               |
| Healthsites autenticado HTTP/cantidad | HTTP 200; array validado; 300 registros; Actions run `47998381668`, artefacto `16139754389`        |
| URL Firebase Hosting staging          | `https://tup-gestion-integral-staging.web.app`                                                     |
| `/version.json` SHA/appEnv            | HTTP 200; `8b76f3f26b1a58282aab17d28d9b3e103627d967`; `staging`; build `2026-12-08T06:33:10.489Z`  |
| Login Firebase desde smoke de Hosting | HTTP 200; autenticado; Actions run `48003051664`, artefacto `16141962009`; ningún token registrado |

## Ensayo de rollback

| Paso                                | Resultado/evidencia                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render: release origen y destino    | `a78d17df8311634d976a021d1289c6a536404e2e` → `1e653314e05f6fe5af08f8ae64dc6e9dcb7a0915` → restaurado a `a78d17df8311634d976a021d1289c6a536404e2e` |
| Render: smoke exacto tras rollback  | Aprobado; Actions run `48003051586`; login técnico; Healthsites HTTP 200/300; artefacto `16141876860`                                             |
| Hosting: release origen y destino   | Pendiente                                                                                                                                         |
| Hosting: smoke exacto tras rollback | Pendiente                                                                                                                                         |
| Tiempo de recuperación              | No medido; registrar durante el ensayo de Hosting                                                                                                 |
| Restauración Render y smoke final   | Aprobado; Actions run `48005678127`; SHA exacto, login técnico y Healthsites HTTP 200/300; artefacto `16142982396`                                |

Resultado final: **Render aprobado; GI-19 no aprobado todavía por rollback/restauración de Hosting pendiente**.
