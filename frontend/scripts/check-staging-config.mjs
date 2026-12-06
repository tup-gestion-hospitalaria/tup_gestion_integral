import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../dist/frontend/browser/', import.meta.url));
const files = (await readdir(directory)).filter((file) => file.endsWith('.js'));
const bundle = (
  await Promise.all(files.map((file) => readFile(join(directory, file), 'utf8')))
).join('\n');
const forbidden = ['127.0.0.1:9099', 'demo-tup-gestion-integral'];

const invalidValue = forbidden.find((value) => bundle.includes(value));
if (invalidValue) {
  throw new Error(`Configuración de emulador en build staging: ${invalidValue}`);
}
if (!bundle.includes('staging')) {
  throw new Error('El build staging no contiene el marcador appEnv staging.');
}

console.log('Configuración staging verificada.');