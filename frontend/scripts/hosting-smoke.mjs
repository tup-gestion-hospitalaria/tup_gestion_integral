export class HostingSmokeError extends Error {
  constructor(message) {
    super(message);
    this.name = 'HostingSmokeError';
  }
}

export async function waitForHostingDeployment(options) {
  const {
    baseUrl,
    expectedCommitSha,
    expectedAppEnv,
    fetchImplementation = globalThis.fetch,
    attempts = 30,
    delayMs = 10_000,
    sleep = delay
  } = options;

  requireHttpsUrl(baseUrl);
  if (!/^[a-f0-9]{40}$/i.test(expectedCommitSha ?? '')) {
    throw new HostingSmokeError('EXPECTED_COMMIT_SHA debe ser un SHA completo.');
  }

  let lastObservation = 'sin respuesta';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const version = await fetchJson(
      fetchImplementation,
      `${stripTrailingSlash(baseUrl)}/version.json?sha=${expectedCommitSha}`
    );
    const actualSha = version.body?.commitSha;
    const actualEnv = version.body?.appEnv;
    lastObservation = `HTTP ${version.status ?? 'sin conexión'}, sha=${shortSha(
      actualSha
    )}, appEnv=${actualEnv ?? 'unknown'}`;

    if (
      version.status === 200 &&
      actualSha?.toLowerCase() === expectedCommitSha.toLowerCase() &&
      actualEnv === expectedAppEnv
    ) {
      const page = await fetchText(fetchImplementation, `${stripTrailingSlash(baseUrl)}/`);
      if (page.status === 200 && /<app-root\b/i.test(page.body ?? '')) {
        return { attemptsUsed: attempt, version: version.body };
      }
      lastObservation = `version correcta; index HTTP ${page.status ?? 'sin conexión'}`;
    }

    if (attempt < attempts) await sleep(delayMs);
  }

  throw new HostingSmokeError(
    `Firebase Hosting no publicó ${shortSha(expectedCommitSha)}. Última observación: ${lastObservation}.`
  );
}

async function fetchJson(fetchImplementation, url) {
  try {
    const response = await fetchImplementation(url, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
    });
    let body = null;
    try {
      body = await response.json();
    } catch {
      // La versión anterior puede no tener version.json todavía.
    }
    return { status: response.status, body };
  } catch {
    return { status: null, body: null };
  }
}

async function fetchText(fetchImplementation, url) {
  try {
    const response = await fetchImplementation(url, {
      headers: { Accept: 'text/html', 'Cache-Control': 'no-cache' }
    });
    return { status: response.status, body: await response.text() };
  } catch {
    return { status: null, body: null };
  }
}

function requireHttpsUrl(value) {
  try {
    if (new URL(value).protocol !== 'https:') throw new Error('protocol');
  } catch {
    throw new HostingSmokeError('WEB_BASE_URL debe ser una URL HTTPS absoluta.');
  }
}

function stripTrailingSlash(value) {
  return value.replace(/\/$/, '');
}

function shortSha(value) {
  return typeof value === 'string' && value ? value.slice(0, 12) : 'unknown';
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
