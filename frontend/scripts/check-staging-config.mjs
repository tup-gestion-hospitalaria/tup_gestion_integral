import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../dist/frontend/browser/', import.meta.url));
const files = (await readdir(directory)).filter((file) => file.endsWith('.js'));
const bundle = (
  await Promise.all(files.map((file) => readFile(join(directory, file), 'utf8')))
).join('\n');
const forbidden = [
  '127.0.0.1:9099',
  'demo-tup-gestion-integral',
  'https://tup-gestion-integral.onrender.com/api',
  'tup-gestion-integral.firebaseapp.com',
];

const invalidValue = forbidden.find((value) => bundle.includes(value));
const expectedBackendApiUrl =
  process.env.EXPECTED_BACKEND_API_URL ??
  'https://gestion-hospitalaria-api-staging.onrender.com/api';
const expectedFirebaseProjectId =
  process.env.EXPECTED_FIREBASE_PROJECT_ID ?? 'tup-gestion-integral-staging';
const expectedFirebaseWebApiKey = process.env.EXPECTED_FIREBASE_WEB_API_KEY;

if (
  !expectedBackendApiUrl.startsWith('https://') ||
  !expectedBackendApiUrl.includes('staging') ||
  expectedBackendApiUrl.includes('tup-gestion-integral.onrender.com')
) {
  throw new Error('EXPECTED_BACKEND_API_URL no identifica una API staging aislada.');
}
if (invalidValue) {
  throw new Error(`Configuración de emulador en build staging: ${invalidValue}`);
}
if (!bundle.includes('staging')) {
  throw new Error('El build staging no contiene el marcador appEnv staging.');
}
if (!bundle.includes(expectedBackendApiUrl)) {
  throw new Error('El build staging no contiene una API aislada de producción.');
}
if (!bundle.includes(expectedFirebaseProjectId)) {
  throw new Error('El build staging no contiene un proyecto Firebase aislado.');
}
if (expectedFirebaseWebApiKey && !bundle.includes(expectedFirebaseWebApiKey)) {
  throw new Error('El build staging no contiene la API key Firebase configurada.');
}

console.log('Configuración staging verificada.');
