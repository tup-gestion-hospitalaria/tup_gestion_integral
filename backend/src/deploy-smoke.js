const DEFAULT_ATTEMPTS = 40;
const DEFAULT_DELAY_MS = 15_000;

export class DeploySmokeError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DeploySmokeError';
  }
}

export async function waitForApiDeployment(options) {
  const {
    baseUrl,
    expectedCommitSha,
    expectedAppEnv,
    fetchImplementation = globalThis.fetch,
    attempts = DEFAULT_ATTEMPTS,
    delayMs = DEFAULT_DELAY_MS,
    sleep = delay
  } = options;

  requireAbsoluteUrl(baseUrl, 'BASE_URL');
  requireCommitSha(expectedCommitSha);

  let lastObservation = 'sin respuesta';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const live = await probeJson(fetchImplementation, baseUrl, '/live');
    const observedSha = live.body?.deploy?.commitSha;
    const observedEnv = live.body?.deploy?.appEnv;
    const shaMatches = equalSha(observedSha, expectedCommitSha);
    const envMatches = !expectedAppEnv || observedEnv === expectedAppEnv;

    lastObservation = summarizeProbe(live, observedSha, observedEnv);
    if (live.status === 200 && live.body?.status === 'ok' && shaMatches && envMatches) {
      const ready = await probeJson(fetchImplementation, baseUrl, '/ready');
      if (
        ready.status === 200 &&
        ready.body?.status === 'ok' &&
        equalSha(ready.body?.deploy?.commitSha, expectedCommitSha) &&
        (!expectedAppEnv || ready.body?.deploy?.appEnv === expectedAppEnv)
      ) {
        return { live, ready, attemptsUsed: attempt };
      }
      lastObservation = `live correcto; ready ${summarizeProbe(
        ready,
        ready.body?.deploy?.commitSha,
        ready.body?.deploy?.appEnv
      )}`;
    }

    if (attempt < attempts) {
      await sleep(delayMs);
    }
  }

  throw new DeploySmokeError(
    `El despliegue no alcanzó el SHA esperado ${shortSha(expectedCommitSha)} ` +
      `en ${attempts} intentos. Última observación: ${lastObservation}.`
  );
}

export async function validateAuthenticatedHealthsites(options) {
  const {
    baseUrl,
    firebaseWebApiKey,
    email,
    password,
    fetchImplementation = globalThis.fetch,
    minimumResults = 1
  } = options;

  requireAbsoluteUrl(baseUrl, 'BASE_URL');
  requireSecret(firebaseWebApiKey, 'FIREBASE_WEB_API_KEY');
  requireSecret(email, 'SMOKE_USER_EMAIL');
  requireSecret(password, 'SMOKE_USER_PASSWORD');

  const token = await signInWithPassword({
    firebaseWebApiKey,
    email,
    password,
    fetchImplementation
  });

  let response;
  try {
    response = await fetchImplementation(`${stripTrailingSlash(baseUrl)}/api/v1/healthsites`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'Cache-Control': 'no-cache'
      }
    });
  } catch {
    throw new DeploySmokeError('No se pudo conectar al endpoint autenticado de Healthsites.');
  }

  const body = await safeJson(response);
  if (response.status !== 200) {
    const code = typeof body?.code === 'string' ? ` (${body.code})` : '';
    throw new DeploySmokeError(
      `Healthsites respondió HTTP ${response.status}${code}; se esperaba 200.`
    );
  }

  validateHealthsitesPayload(body, minimumResults);
  return { status: response.status, count: body.length };
}

export function validateHealthsitesPayload(body, minimumResults = 1) {
  if (!Array.isArray(body)) {
    throw new DeploySmokeError('Healthsites no devolvió un array JSON.');
  }
  if (body.length < minimumResults) {
    throw new DeploySmokeError(
      `Healthsites devolvió ${body.length} centros; se esperaban al menos ${minimumResults}.`
    );
  }

  for (const [index, item] of body.entries()) {
    if (!isRecord(item)) {
      throw new DeploySmokeError(`Healthsites[${index}] no es un objeto.`);
    }
    for (const field of ['id', 'name', 'city', 'address', 'type']) {
      if (typeof item[field] !== 'string' || !item[field].trim()) {
        throw new DeploySmokeError(`Healthsites[${index}].${field} no es texto válido.`);
      }
    }
    for (const field of ['latitude', 'longitude']) {
      if (item[field] !== null && !Number.isFinite(item[field])) {
        throw new DeploySmokeError(`Healthsites[${index}].${field} no es número ni null.`);
      }
    }
    if (item.googleMapsUrl !== null && typeof item.googleMapsUrl !== 'string') {
      throw new DeploySmokeError(
        `Healthsites[${index}].googleMapsUrl no es texto ni null.`
      );
    }
  }
}

export async function signInWithPassword(options) {
  const { firebaseWebApiKey, email, password, fetchImplementation } = options;
  let response;
  try {
    response = await fetchImplementation(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true })
      }
    );
  } catch {
    throw new DeploySmokeError('No se pudo autenticar el usuario técnico de smoke.');
  }

  const body = await safeJson(response);
  if (response.status !== 200 || typeof body?.idToken !== 'string' || !body.idToken) {
    const authCode = body?.error?.message;
    const suffix = typeof authCode === 'string' ? ` (${authCode})` : '';
    throw new DeploySmokeError(
      `Firebase Auth rechazó al usuario técnico con HTTP ${response.status}${suffix}.`
    );
  }
  return body.idToken;
}

async function probeJson(fetchImplementation, baseUrl, path) {
  try {
    const response = await fetchImplementation(`${stripTrailingSlash(baseUrl)}${path}`, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
    });
    return { path, status: response.status, body: await safeJson(response) };
  } catch {
    return { path, status: null, body: null };
  }
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function summarizeProbe(probe, sha, appEnv) {
  const status = probe.status ?? 'sin conexión';
  return `HTTP ${status}, sha=${shortSha(sha)}, appEnv=${appEnv ?? 'unknown'}`;
}

function equalSha(actual, expected) {
  return (
    typeof actual === 'string' &&
    typeof expected === 'string' &&
    actual.toLowerCase() === expected.toLowerCase()
  );
}

function requireCommitSha(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{40}$/i.test(value)) {
    throw new DeploySmokeError('EXPECTED_COMMIT_SHA debe ser un SHA Git completo de 40 caracteres.');
  }
}

function requireAbsoluteUrl(value, name) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protocol');
  } catch {
    throw new DeploySmokeError(`${name} debe ser una URL HTTP(S) absoluta.`);
  }
}

function requireSecret(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new DeploySmokeError(`Falta configurar ${name}.`);
  }
}

function stripTrailingSlash(value) {
  return value.replace(/\/$/, '');
}

function shortSha(value) {
  return typeof value === 'string' && value ? value.slice(0, 12) : 'unknown';
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
