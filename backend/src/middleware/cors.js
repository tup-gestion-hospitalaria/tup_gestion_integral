/**
 * CORS Middleware con validación de orígenes permitidos.
 *
 * @param {Object} options
 * @param {string|string[]} [options.allowedOrigins] - Lista o string separado por comas de orígenes permitidos.
 *                                                     Sin configuración se deniega todo origen cross-site.
 */
export function createCorsMiddleware(options = {}) {
  const envOrigins = process.env.CORS_ALLOWED_ORIGINS || process.env.CORS_ORIGIN;
  const configured = options.allowedOrigins ?? envOrigins ?? [];

  let allowedList = [];

  if (Array.isArray(configured)) {
    allowedList = configured.map((origin) => origin.trim()).filter(Boolean);
  } else if (typeof configured === 'string') {
    allowedList = configured
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  // La API usa credenciales: el comodín no es una política CORS segura.
  allowedList = allowedList.filter((origin) => origin !== '*');

  const allowedHeaders =
    options.allowedHeaders ??
    'Content-Type, Authorization, Idempotency-Key, X-Request-Id';
  const allowedMethods =
    options.allowedMethods ?? 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
  const exposedHeaders =
    options.exposedHeaders ??
    'Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset';

  return function corsMiddleware(request, response, next) {
    const origin = request.headers.origin;

    // Si no hay Origin en el request (ej. request server-to-server o same-origin), continuamos
    if (!origin) {
      return next();
    }

    const isAllowed = allowedList.includes(origin);

    if (isAllowed) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Access-Control-Allow-Credentials', 'true');
      response.setHeader('Access-Control-Allow-Headers', allowedHeaders);
      response.setHeader('Access-Control-Allow-Methods', allowedMethods);
      response.setHeader('Access-Control-Expose-Headers', exposedHeaders);
      response.setHeader('Access-Control-Max-Age', '86400');

      if (request.method === 'OPTIONS') {
        return response.sendStatus(204);
      }

      return next();
    }

    // Si el origen no está permitido y es preflight OPTIONS, rechazamos con 403
    if (request.method === 'OPTIONS') {
      return response.status(403).json({
        message: 'Origen no permitido por política CORS.'
      });
    }

    // Para requests normales de orígenes no permitidos, no agregamos header CORS
    response.setHeader('Vary', 'Origin');
    return response.status(403).json({
      message: 'Origen no permitido por política CORS.'
    });
  };
}
