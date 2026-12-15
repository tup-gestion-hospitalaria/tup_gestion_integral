import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createApp } from '../src/app.js';
import { PatientStore } from '../src/patient-store.js';
import { redact, createLogger } from '../src/middleware/logger.js';
import { createRateLimiter } from '../src/middleware/rate-limiter.js';

let baseUrl;
let server;
let currentApp;
let capturedLogs = [];

async function withServer(app, callback) {
  const temporaryServer = app.listen(0);
  await new Promise((resolve) => temporaryServer.once('listening', resolve));
  const url = `http://127.0.0.1:${temporaryServer.address().port}`;

  try {
    await callback(url);
  } finally {
    await new Promise((resolve, reject) =>
      temporaryServer.close((error) => (error ? reject(error) : resolve()))
    );
  }
}

const testLogger = createLogger({
  writer: (line) => {
    try {
      capturedLogs.push(JSON.parse(line));
    } catch {
      capturedLogs.push(line);
    }
  }
});

const decodedTokens = {
  'user-token': {
    uid: 'user-1',
    email: 'user@example.com',
    name: 'Usuario de prueba',
    role: 'user',
    status: 'approved',
    active: true
  },
  'admin-token': {
    uid: 'admin-1',
    email: 'admin@example.com',
    name: 'Administrador de prueba',
    role: 'admin',
    status: 'approved',
    active: true
  }
};

async function verifyIdToken(token) {
  if (token === 'revoked-token') {
    const error = new Error('Token has been revoked');
    error.code = 'auth/id-token-revoked';
    throw error;
  }

  const decoded = decodedTokens[token];
  if (!decoded) {
    throw new Error('Token inválido');
  }
  return decoded;
}

before(async () => {
  currentApp = createApp(new PatientStore([]), {
    verifyIdToken,
    corsAllowedOrigins: ['http://localhost:4201', 'https://mi-hospital.com'],
    logger: testLogger,
    rateLimitOptions: {
      enabled: false
    }
  });

  server = currentApp.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  capturedLogs = [];
});

test('GI-14: Security Headers están presentes y X-Powered-By está deshabilitado', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);

  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.match(
    response.headers.get('strict-transport-security'),
    /max-age=31536000/
  );
  assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
  assert.match(response.headers.get('permissions-policy'), /geolocation=\(\)/);
  assert.equal(response.headers.get('cross-origin-opener-policy'), 'same-origin');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
});

test('GI-14: CORS permite origen autorizado y responde preflight OPTIONS', async () => {
  // Solicitud normal con Origin permitido
  const response = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'http://localhost:4201' }
  });
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get('access-control-allow-origin'),
    'http://localhost:4201'
  );
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(
    response.headers.get('access-control-expose-headers'),
    /Retry-After/
  );

  // Preflight OPTIONS con Origin permitido
  const preflightResponse = await fetch(`${baseUrl}/api/v1/patients`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://mi-hospital.com',
      'Access-Control-Request-Method': 'POST'
    }
  });
  assert.equal(preflightResponse.status, 204);
  assert.equal(
    preflightResponse.headers.get('access-control-allow-origin'),
    'https://mi-hospital.com'
  );
  assert.match(
    preflightResponse.headers.get('access-control-allow-methods'),
    /POST/
  );
});

test('GI-14: CORS rechaza origen no autorizado con 403', async () => {
  // Solicitud normal de origen malicioso
  const response = await fetch(`${baseUrl}/health`, {
    headers: { Origin: 'http://malicious-site.com' }
  });
  assert.equal(response.status, 403);
  const data = await response.json();
  assert.match(data.message, /CORS/);
  assert.equal(response.headers.get('access-control-allow-origin'), null);

  // Preflight OPTIONS de origen no autorizado
  const preflight = await fetch(`${baseUrl}/api/v1/patients`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://malicious-site.com' }
  });
  assert.equal(preflight.status, 403);
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);
});

test('GI-14: Request ID asigna UUID si no existe y propaga X-Request-Id recibido', async () => {
  // Sin header previo: genera UUID
  const res1 = await fetch(`${baseUrl}/health`);
  const reqId1 = res1.headers.get('x-request-id');
  assert.ok(reqId1);
  assert.match(
    reqId1,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  );

  // Con header previo válido: propaga el recibido
  const customId = 'custom-trace-id-abc123';
  const res2 = await fetch(`${baseUrl}/health`, {
    headers: { 'X-Request-Id': customId }
  });
  assert.equal(res2.headers.get('x-request-id'), customId);
});

test('GI-14: Rate limiting controla solicitudes y retorna 429 con Retry-After', async () => {
  const rateLimitApp = createApp(new PatientStore([]), {
    rateLimiter: createRateLimiter({
      windowMs: 2000,
      max: 2,
      keyGenerator: () => 'test-ip-key'
    })
  });
  const customServer = rateLimitApp.listen(0);
  await new Promise((resolve) => customServer.once('listening', resolve));
  const port = customServer.address().port;
  const url = `http://127.0.0.1:${port}/api/rate-limit-probe`;

  try {
    const res1 = await fetch(url);
    assert.equal(res1.status, 404);
    assert.equal(res1.headers.get('ratelimit-remaining'), '1');

    const res2 = await fetch(url);
    assert.equal(res2.status, 404);
    assert.equal(res2.headers.get('ratelimit-remaining'), '0');

    // 3ra solicitud: supera el límite de 2
    const res3 = await fetch(url);
    assert.equal(res3.status, 429);
    assert.ok(res3.headers.get('retry-after'));
    const body = await res3.json();
    assert.match(body.message, /Demasiadas solicitudes/);
  } finally {
    customServer.close();
  }
});

test('GI-14: Redacción de datos sensibles en objetos y logs estructurados', () => {
  const sensitivePayload = {
    user: 'admin',
    password: 'SuperSecretPassword123',
    token: 'eyJhbGciOi...',
    authorization: 'Bearer secret_token_xyz',
    apiKey: 'hs_live_12345',
    patient: {
      name: 'Juan Pérez',
      dni: '12345678',
      documentNumber: '12345678',
      email: 'juan@example.com',
      phone: '+54911000000',
      medicalRecord: 'Historia confidencial'
    }
  };

  const redacted = redact(sensitivePayload);

  assert.equal(redacted.user, 'admin');
  assert.equal(redacted.password, '[REDACTED]');
  assert.equal(redacted.token, '[REDACTED]');
  assert.equal(redacted.authorization, '[REDACTED]');
  assert.equal(redacted.apiKey, '[REDACTED]');
  assert.equal(redacted.patient.dni, '[REDACTED]');
  assert.equal(redacted.patient.documentNumber, '[REDACTED]');
  assert.equal(redacted.patient.email, '[REDACTED]');
  assert.equal(redacted.patient.phone, '[REDACTED]');
  assert.equal(redacted.patient.medicalRecord, '[REDACTED]');
  assert.equal(redacted.patient.name, 'Juan Pérez');
});

test('GI-14: Errores devuelven 400 para JSON inválido y 413 para payload excesivo', async () => {
  // JSON inválido -> 400
  const malformedRes = await fetch(`${baseUrl}/api/v1/patients`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin-token'
    },
    body: '{"invalidJson: true'
  });
  assert.equal(malformedRes.status, 400);
  const malformedData = await malformedRes.json();
  assert.equal(malformedData.message, 'JSON inválido.');

  // Payload excesivo (> 8kb) -> 413
  const hugeBody = JSON.stringify({ data: 'A'.repeat(9000) });
  const hugeRes = await fetch(`${baseUrl}/api/v1/patients`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin-token'
    },
    body: hugeBody
  });
  assert.equal(hugeRes.status, 413);
  const hugeData = await hugeRes.json();
  assert.equal(hugeData.message, 'El cuerpo de la solicitud es demasiado grande.');
});

test('GI-14: Detección y rechazo de tokens revocados con 401 TOKEN_REVOKED', async () => {
  const response = await fetch(`${baseUrl}/api/v1/patients`, {
    headers: {
      Authorization: 'Bearer revoked-token'
    }
  });

  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.code, 'TOKEN_REVOKED');
  assert.match(body.message, /revocado/i);
});

test('GI-14: CORS deniega cross-origin por defecto y no acepta comodín con credenciales', async () => {
  const previousAllowed = process.env.CORS_ALLOWED_ORIGINS;
  const previousOrigin = process.env.CORS_ORIGIN;
  delete process.env.CORS_ALLOWED_ORIGINS;
  delete process.env.CORS_ORIGIN;

  const defaultApp = createApp(new PatientStore([]), {
    rateLimiter: false
  });
  const wildcardApp = createApp(new PatientStore([]), {
    corsAllowedOrigins: '*',
    rateLimiter: false
  });

  if (previousAllowed === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
  else process.env.CORS_ALLOWED_ORIGINS = previousAllowed;
  if (previousOrigin === undefined) delete process.env.CORS_ORIGIN;
  else process.env.CORS_ORIGIN = previousOrigin;

  for (const app of [defaultApp, wildcardApp]) {
    await withServer(app, async (url) => {
      const crossOrigin = await fetch(`${url}/health`, {
        headers: { Origin: 'https://attacker.example' }
      });
      assert.equal(crossOrigin.status, 403);
      assert.equal(crossOrigin.headers.get('access-control-allow-origin'), null);

      const sameOrigin = await fetch(`${url}/health`);
      assert.equal(sameOrigin.status, 200);
    });
  }
});

test('GI-14: Rate limiting lee variables válidas y usa valores seguros ante entradas inválidas', async () => {
  const previousWindow = process.env.RATE_LIMIT_WINDOW_MS;
  const previousMax = process.env.RATE_LIMIT_MAX_REQUESTS;
  process.env.RATE_LIMIT_WINDOW_MS = '2000';
  process.env.RATE_LIMIT_MAX_REQUESTS = '2';
  const configuredLimiter = createRateLimiter();

  process.env.RATE_LIMIT_WINDOW_MS = '-1';
  process.env.RATE_LIMIT_MAX_REQUESTS = 'not-a-number';
  const fallbackLimiter = createRateLimiter();

  if (previousWindow === undefined) delete process.env.RATE_LIMIT_WINDOW_MS;
  else process.env.RATE_LIMIT_WINDOW_MS = previousWindow;
  if (previousMax === undefined) delete process.env.RATE_LIMIT_MAX_REQUESTS;
  else process.env.RATE_LIMIT_MAX_REQUESTS = previousMax;

  try {
    await withServer(
      createApp(new PatientStore([]), { rateLimiter: configuredLimiter }),
      async (url) => {
        const first = await fetch(`${url}/api/rate-limit-probe`);
        const second = await fetch(`${url}/api/rate-limit-probe`);
        const third = await fetch(`${url}/api/rate-limit-probe`);
        assert.equal(first.headers.get('ratelimit-limit'), '2');
        assert.equal(second.status, 404);
        assert.equal(third.status, 429);
      }
    );

    await withServer(
      createApp(new PatientStore([]), { rateLimiter: fallbackLimiter }),
      async (url) => {
        const response = await fetch(`${url}/api/rate-limit-probe`);
        assert.equal(response.headers.get('ratelimit-limit'), '100');
      }
    );
  } finally {
    configuredLimiter.destroy();
    fallbackLimiter.destroy();
  }
});

test('GI-14: /health permanece disponible aunque la cuota general esté agotada', async () => {
  const limiter = createRateLimiter({ windowMs: 2000, max: 1 });

  try {
    await withServer(
      createApp(new PatientStore([]), { rateLimiter: limiter }),
      async (url) => {
        const apiRequest = await fetch(`${url}/api/rate-limit-probe`);
        const blockedApiRequest = await fetch(`${url}/api/rate-limit-probe`);
        const firstHealth = await fetch(`${url}/health`);
        const secondHealth = await fetch(`${url}/health`);
        const firstLive = await fetch(`${url}/live`);
        const firstReady = await fetch(`${url}/ready`);

        assert.equal(apiRequest.status, 404);
        assert.equal(blockedApiRequest.status, 429);
        assert.equal(firstHealth.status, 200);
        assert.equal(secondHealth.status, 200);
        assert.equal(firstLive.status, 200);
        assert.equal(firstReady.status, 200);
        assert.equal(firstHealth.headers.get('ratelimit-limit'), null);
        assert.deepEqual(await secondHealth.json(), {
          status: 'ok',
          deploy: {
            commitSha: 'unknown',
            branch: 'unknown',
            appEnv: 'development'
          }
        });
      }
    );
  } finally {
    limiter.destroy();
  }
});

test('GI-14: X-Forwarded-For solo se considera detrás del único proxy confiable', async () => {
  const untrustedLimiter = createRateLimiter({ windowMs: 2000, max: 1 });
  const trustedLimiter = createRateLimiter({ windowMs: 2000, max: 1 });

  try {
    await withServer(
      createApp(new PatientStore([]), {
        rateLimiter: untrustedLimiter,
        trustProxyHops: 0
      }),
      async (url) => {
        const first = await fetch(`${url}/api/rate-limit-probe`, {
          headers: { 'X-Forwarded-For': '198.51.100.10' }
        });
        const spoofed = await fetch(`${url}/api/rate-limit-probe`, {
          headers: { 'X-Forwarded-For': '203.0.113.20' }
        });
        assert.equal(first.status, 404);
        assert.equal(spoofed.status, 429);
      }
    );

    await withServer(
      createApp(new PatientStore([]), {
        rateLimiter: trustedLimiter,
        trustProxyHops: 1
      }),
      async (url) => {
        const firstClient = await fetch(`${url}/api/rate-limit-probe`, {
          headers: { 'X-Forwarded-For': '198.51.100.10' }
        });
        const secondClient = await fetch(`${url}/api/rate-limit-probe`, {
          headers: { 'X-Forwarded-For': '203.0.113.20' }
        });
        assert.equal(firstClient.status, 404);
        assert.equal(secondClient.status, 404);
      }
    );
  } finally {
    untrustedLimiter.destroy();
    trustedLimiter.destroy();
  }
});

test('GI-14: Redacción cubre mensajes, claves derivadas, profundidad y ciclos', () => {
  const nested = {};
  let cursor = nested;
  for (let depth = 0; depth < 10; depth += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  cursor.userEmail = 'deep@example.com';
  nested.self = nested;

  const result = redact({
    message: 'Fallo para patient@example.com password=hunter2 token=abc123',
    nested
  });
  const serialized = JSON.stringify(result);

  assert.doesNotMatch(serialized, /patient@example\.com|deep@example\.com|hunter2|abc123/);
  assert.match(serialized, /\[REDACTED\]/);
  assert.equal(result.nested.self, '[Circular]');
});
