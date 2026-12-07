import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const indexPath = join(packageRoot, 'dist/frontend/browser/index.html');

const html = await readFile(indexPath, 'utf8');

if (!html.includes('<app-root>')) {
  console.error(`Missing <app-root> in ${indexPath}`);
  process.exit(1);
}

const versionPath = join(packageRoot, 'dist/frontend/browser/version.json');
const version = JSON.parse(await readFile(versionPath, 'utf8'));
if (version.commitSha !== 'local' && !/^[a-f0-9]{40}$/i.test(version.commitSha)) {
  throw new Error('version.json no contiene un commit SHA válido.');
}
if (!['staging', 'production'].includes(version.appEnv)) {
  throw new Error('version.json no contiene un appEnv válido.');
}

console.log(`Smoke check passed: ${indexPath}`);
