# Evidencia GI-19 — despliegue y rollback de staging

Estado actual: **rollbacks y restauraciones de Render y Firebase Hosting validados en staging**.

No incluir tokens, contraseñas ni service accounts en esta evidencia. Producción no fue modificada.

| Campo                                 | Valor                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Fecha y responsable                   | 2026-12-08, validación GI-19                                                                       |
| SHA Render validado                   | `a78d17df8311634d976a021d1289c6a536404e2e`                                                         |
| URL Render staging                    | `https://gestion-hospitalaria-api-staging-0dpl.onrender.com`                                       |
| ID deploy Render inicial              | No informado; SHA y ejecuciones de Actions registrados                                             |
| `/live` SHA/branch/appEnv             | HTTP 200; `a78d17df8311634d976a021d1289c6a536404e2e`; `19-deploy`; `staging`                       |
| `/ready` HTTP/SHA                     | HTTP 200; `a78d17df8311634d976a021d1289c6a536404e2e`                                               |
| Auto-Deploy Render                    | `On Commit`, reactivado manualmente y confirmado por la persona operadora                          |
| Healthsites autenticado HTTP/cantidad | HTTP 200; array validado; 300 registros; Actions run `47998381668`, artefacto `16139754389`        |
| URL Firebase Hosting staging          | `https://tup-gestion-integral-staging.web.app`                                                     |
| `/version.json` SHA/appEnv final      | HTTP 200; restaurado `8b76f3f26b1a58282aab17d28d9b3e103627d967`; `staging`; build `2026-12-08T06:33:10.489Z` |
| Login Firebase desde smoke final      | HTTP 200; autenticado; Actions run `48008854163`, artefacto `16145375292`; ningún token registrado      |

## Ensayo de rollback

| Paso                                | Resultado/evidencia                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render: release origen y destino    | `a78d17df8311634d976a021d1289c6a536404e2e` → `1e653314e05f6fe5af08f8ae64dc6e9dcb7a0915` → restaurado a `a78d17df8311634d976a021d1289c6a536404e2e` |
| Render: smoke exacto tras rollback  | Aprobado; Actions run `48003051586`; login técnico; Healthsites HTTP 200/300; artefacto `16141876860`                                             |
| Hosting: release origen y destino   | Versión `227baf`, SHA `8b76f3f26b1a58282aab17d28d9b3e103627d967` → versión `07d51c`, SHA `8cc00f118e58ef67f07d7995d325b502e2348193` |
| Hosting: smoke exacto tras rollback | Aprobado; Actions run `48007949417`; SHA y `appEnv` exactos, HTML válido, login Firebase HTTP 200; 1 intento; artefacto `16144676517`                |
| Tiempo de recuperación              | Rollback manual informado a las 04:04 ART, precisión de un minuto (`07:04:00Z`–`07:04:59Z`); validación completada `07:08:10Z`; intervalo verificable: 3 min 11 s–4 min 10 s |
| Restauración Render y smoke final   | Aprobado; Actions run `48005678127`; SHA exacto, login técnico y Healthsites HTTP 200/300; artefacto `16142982396`                                |
| Restauración Hosting y smoke final  | Aprobado; versión `227baf`; Actions run `48008854163`; SHA y `appEnv` exactos, HTML válido, login Firebase HTTP 200; 1 intento; artefacto `16145375292` |
| Tiempo de validación de restauración | Hora manual no informada. Primer avistamiento automatizado `07:13:37.5342987Z`; smoke aprobado `07:14:25.6931548Z`; run completado `07:14:30Z`. Validación desde el primer avistamiento: 52.5 s |

La solicitud auditada fue el commit `ca7a53893a77faf992eb57661a74b2773a0ab156`. El workflow de despliegue de Hosting asociado, run `48007949376`, quedó `skipped`; no se generó un nuevo despliegue. El artefacto del smoke tiene digest `sha256:3d634bda1274944f3615976e9d6b4904ee872a4cd994c6c537211436790680da`.

Tras el smoke, `/live` y `/ready` de Render seguían respondiendo HTTP 200 con SHA `a78d17df8311634d976a021d1289c6a536404e2e`, rama `19-deploy` y `appEnv=staging`. Esto confirma el estado servido; la ausencia absoluta de despliegues intermedios solo puede corroborarse en el historial del panel de Render.

La restauración de Hosting fue solicitada en `7c0a2cf615bf3294474fda721d17140e68272f41`. El workflow de despliegue asociado, run `48008854127`, quedó `skipped`, por lo que no se creó una release. El artefacto final tiene digest `sha256:db193873ddda63af2438b74c65fe479a218c8e475b473c4083e66bfb8ab27d35`.

El CI del HEAD de la restauración, run `48008860963`, aprobó Backend, Frontend e Integration, incluidas las regresiones de despliegue y las validaciones de build/aislamiento de staging.

Resultado final: **criterios técnicos de GI-19 aprobados en staging; PR pendiente únicamente de autorización de merge**.
