import { copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { parseDeploymentConfig, renderEnvironmentModule } from './deploy-config.mjs';

const config = parseDeploymentConfig(process.env);
const canonicalTarget = new URL('../src/environments/environment.ts', import.meta.url);
const stagingTarget = new URL('../src/environments/environment.staging.ts', import.meta.url);
const renderedEnvironment = renderEnvironmentModule(config);

// Angular requires the source side of a fileReplacement to exist before it can
// replace it. environment.ts is intentionally ignored in git, so materialize it
// in clean CI checkouts as well as the isolated staging replacement.
await writeFile(canonicalTarget, renderedEnvironment, 'utf8');
if (config.appEnv === 'staging') {
  await writeFile(stagingTarget, renderedEnvironment, 'utf8');
}
await copyFile(
  new URL('../src/app/firebase.example.ts', import.meta.url),
  new URL('../src/app/firebase.ts', import.meta.url),
);

console.log(
  `Configuración ${config.appEnv} materializada para Firebase ${config.firebaseConfig.projectId}.`,
);
