import { copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { parseDeploymentConfig, renderEnvironmentModule } from './deploy-config.mjs';

const config = parseDeploymentConfig(process.env);
const target = new URL(
  config.appEnv === 'staging'
    ? '../src/environments/environment.staging.ts'
    : '../src/environments/environment.ts',
  import.meta.url
);

await writeFile(target, renderEnvironmentModule(config), 'utf8');
await copyFile(
  new URL('../src/app/firebase.example.ts', import.meta.url),
  new URL('../src/app/firebase.ts', import.meta.url)
);

console.log(
  `Configuración ${config.appEnv} materializada para Firebase ${config.firebaseConfig.projectId}.`
);
