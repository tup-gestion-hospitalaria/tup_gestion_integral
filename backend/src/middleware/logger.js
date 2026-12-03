const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'token',
  'idtoken',
  'refreshtoken',
  'password',
  'secret',
  'key',
  'apikey',
  'dni',
  'documentnumber',
  'phone',
  'telephone',
  'email',
  'medicalrecord',
  'birthdate'
]);

function normalizeKey(key) {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isSensitiveKey(key) {
  const normalized = normalizeKey(key);
  if (SENSITIVE_KEYS.has(normalized)) return true;

  return [
    'authorization',
    'password',
    'refreshtoken',
    'idtoken',
    'apikey',
    'documentnumber',
    'medicalrecord',
    'birthdate',
    'email',
    'phone'
  ].some((suffix) => normalized.endsWith(suffix));
}

function redactString(value) {
  return value
    .replace(/bearer\s+[a-zA-Z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED]')
    .replace(
      /\b(password|passphrase|secret|token|api[ _-]?key|authorization|cookie|dni|document[ _-]?number|medical[ _-]?record|birth[ _-]?date|phone|telephone)\b\s*[:=]\s*([^\s,;]+)/gi,
      '$1=[REDACTED]'
    )
    .replace(
      /\beyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
      '[REDACTED]'
    );
}

/**
 * Redacta valores sensibles de un objeto de forma recursiva sin mutar el original.
 *
 * @param {any} value
 * @param {number} [depth=0]
 * @returns {any}
 */
export function redact(value) {
  const seen = new WeakSet();

  function visit(current, depth) {
    if (current === null || current === undefined) {
      return current;
    }

    // No devolver estructuras profundas sin sanear.
    if (depth > 20) {
      return '[REDACTED]';
    }

    if (typeof current === 'string') {
      return redactString(current);
    }

    if (Array.isArray(current)) {
      if (seen.has(current)) return '[Circular]';
      seen.add(current);
      return current.map((item) => visit(item, depth + 1));
    }

    if (typeof current === 'object') {
      if (seen.has(current)) return '[Circular]';
      seen.add(current);

      if (current instanceof Date) return current.toISOString();

      const result = {};
      for (const [key, nestedValue] of Object.entries(current)) {
        if (isSensitiveKey(key)) {
          result[key] = '[REDACTED]';
        } else {
          result[key] = visit(nestedValue, depth + 1);
        }
      }
      return result;
    }

    return current;
  }

  return visit(value, 0);
}

/**
 * Crea un logger estructurado con redacción de datos sensibles.
 *
 * @param {Object} options
 * @param {Function} [options.writer] - Función de salida (por defecto console.log).
 * @param {boolean} [options.silent=false] - Si es true, suprime salida.
 */
export function createLogger(options = {}) {
  const writer = options.writer ?? ((line) => console.log(line));
  const silent = options.silent ?? false;

  function log(level, message, meta = {}) {
    if (silent) return;

    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message: typeof message === 'string' ? redact(message) : undefined,
      ...(typeof message === 'object' ? redact(message) : {}),
      ...redact(meta)
    };

    writer(JSON.stringify(entry));
  }

  return {
    info: (msg, meta) => log('info', msg, meta),
    warn: (msg, meta) => log('warn', msg, meta),
    error: (msg, meta) => log('error', msg, meta),
    redact
  };
}

/**
 * Middleware HTTP para registro de solicitudes con Request ID y métricas.
 *
 * @param {Object} options
 * @param {ReturnType<typeof createLogger>} [options.logger]
 */
export function requestLogger(options = {}) {
  const logger = options.logger ?? createLogger(options);

  return function requestLoggerMiddleware(request, response, next) {
    const start = Date.now();

    response.on('finish', () => {
      const durationMs = Date.now() - start;
      const statusCode = response.statusCode;
      const level = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';

      // Redactar query params sensibles de la URL
      let cleanUrl = request.originalUrl || request.url;
      try {
        const parsed = new URL(cleanUrl, 'http://localhost');
        for (const [key] of parsed.searchParams) {
          if (isSensitiveKey(key)) {
            parsed.searchParams.set(key, '[REDACTED]');
          }
        }
        cleanUrl = parsed.pathname + parsed.search;
      } catch {
        // En caso de URL relativa simple sin formato complejo
      }

      logger[level]('HTTP_REQUEST', {
        requestId: request.id,
        method: request.method,
        url: cleanUrl,
        statusCode,
        durationMs
      });
    });

    next();
  };
}
