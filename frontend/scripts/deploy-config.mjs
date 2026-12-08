const REQUIRED_FIREBASE_FIELDS = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
];

export function parseDeploymentConfig(environment) {
  const appEnv = environment.APP_ENV;
  if (!['staging', 'production'].includes(appEnv)) {
    throw new Error('APP_ENV debe ser staging o production.');
  }

  const backendApiUrl = requireHttpsUrl(environment.BACKEND_API_URL, 'BACKEND_API_URL');
  let firebaseConfig;
  try {
    firebaseConfig = JSON.parse(environment.FIREBASE_WEB_CONFIG_JSON ?? '');
  } catch {
    throw new Error('FIREBASE_WEB_CONFIG_JSON debe ser JSON válido.');
  }

  for (const field of REQUIRED_FIREBASE_FIELDS) {
    const value = firebaseConfig?.[field];
    if (typeof value !== 'string' || !value.trim() || /replace-with|example/i.test(value)) {
      throw new Error(`Firebase ${field} no está configurado para ${appEnv}.`);
    }
  }

  const firebaseWebApiKey = environment.FIREBASE_WEB_API_KEY?.trim();
  if (firebaseWebApiKey && firebaseConfig.apiKey !== firebaseWebApiKey) {
    throw new Error('FIREBASE_WEB_CONFIG_JSON.apiKey no coincide con FIREBASE_WEB_API_KEY.');
  }

  if (appEnv === 'staging') {
    if (firebaseConfig.projectId === 'tup-gestion-integral') {
      throw new Error('Staging no puede usar el proyecto Firebase de producción.');
    }
    if (backendApiUrl.includes('tup-gestion-integral.onrender.com')) {
      throw new Error('Staging no puede usar la API Render de producción.');
    }
  }

  return { appEnv, backendApiUrl, firebaseConfig };
}

export function renderEnvironmentModule(config) {
  return `// Generado durante el deploy; no versionar valores sensibles.\nexport const environment = ${JSON.stringify(
    {
      production: true,
      appEnv: config.appEnv,
      backendApiUrl: config.backendApiUrl,
      useAuthEmulator: false,
      firebaseConfig: config.firebaseConfig,
    },
    null,
    2,
  )} as const;\n`;
}

function requireHttpsUrl(value, name) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') throw new Error('protocol');
    return url.toString().replace(/\/$/, '');
  } catch {
    throw new Error(`${name} debe ser una URL HTTPS absoluta.`);
  }
}
