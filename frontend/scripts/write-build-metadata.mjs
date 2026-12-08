import { writeFile } from 'node:fs/promises';

const appEnv = process.argv[2];
if (!['staging', 'production'].includes(appEnv)) {
  throw new Error('Uso: node scripts/write-build-metadata.mjs <staging|production>');
}

const commitSha = process.env.GIT_COMMIT_SHA?.trim() || 'local';
if (commitSha !== 'local' && !/^[a-f0-9]{40}$/i.test(commitSha)) {
  throw new Error('GIT_COMMIT_SHA debe ser un SHA Git completo de 40 caracteres.');
}

await writeFile(
  new URL('../dist/frontend/browser/version.json', import.meta.url),
  `${JSON.stringify({ commitSha, appEnv, builtAt: new Date().toISOString() }, null, 2)}\n`,
  'utf8'
);
console.log(`Metadatos de build escritos: ${appEnv} ${commitSha.slice(0, 12)}.`);
