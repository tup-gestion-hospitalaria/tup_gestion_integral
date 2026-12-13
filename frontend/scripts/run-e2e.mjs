import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { access, readFile, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryDirectory = resolve(frontendDirectory, '..');
const backendDirectory = join(repositoryDirectory, 'backend');
const projectId = 'demo-tup-gestion-integral';
const managedChildren = new Set();
let shuttingDown = false;

const managedConfigs = [
  {
    target: join(frontendDirectory, 'src', 'app', 'firebase.ts'),
    example: join(frontendDirectory, 'src', 'app', 'firebase.example.ts'),
  },
  {
    target: join(frontendDirectory, 'src', 'environments', 'environment.ts'),
    example: join(frontendDirectory, 'src', 'environments', 'environment.example.ts'),
  },
];

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function materializeConfigs(configs, snapshots) {
  for (const config of configs) {
    const existed = await exists(config.target);
    snapshots.push({ ...config, existed, content: existed ? await readFile(config.target) : null });
    await writeFile(config.target, await readFile(config.example));
  }
}

async function restoreConfigs(snapshots) {
  const errors = [];
  for (const snapshot of [...snapshots].reverse()) {
    try {
      if (snapshot.existed) {
        await writeFile(snapshot.target, snapshot.content);
      } else {
        await rm(snapshot.target, { force: true });
      }
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) {
    throw new AggregateError(errors, 'No se pudieron restaurar todos los archivos E2E.');
  }
}

export async function withMaterializedConfigs(configs, operation) {
  const snapshots = [];
  try {
    await materializeConfigs(configs, snapshots);
    return await operation();
  } finally {
    await restoreConfigs(snapshots);
  }
}

function spawnNode(modulePath, args = [], options = {}) {
  const child = spawn(process.execPath, [modulePath, ...args], {
    cwd: options.cwd ?? frontendDirectory,
    env: options.env ?? process.env,
    stdio: 'inherit',
    windowsHide: true,
  });
  managedChildren.add(child);
  child.once('exit', () => managedChildren.delete(child));
  return child;
}

function completion(child, label) {
  return new Promise((resolveCompletion, rejectCompletion) => {
    child.once('error', rejectCompletion);
    child.once('exit', (code, signal) => {
      if (code === 0) {
        resolveCompletion();
        return;
      }
      rejectCompletion(new Error(`${label} terminó con ${signal ?? `código ${code}`}.`));
    });
  });
}

async function terminate(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;

  if (process.platform === 'win32') {
    await new Promise((resolveTermination) => {
      const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.once('error', resolveTermination);
      killer.once('exit', resolveTermination);
    });
    return;
  }

  child.kill('SIGTERM');
  await Promise.race([
    new Promise((resolveTermination) => child.once('exit', resolveTermination)),
    new Promise((resolveTermination) => setTimeout(resolveTermination, 5_000)),
  ]);
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
}

async function portIsOpen(port) {
  return new Promise((resolvePort) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolvePort(true);
    });
    const close = () => {
      socket.destroy();
      resolvePort(false);
    };
    socket.once('error', close);
    socket.once('timeout', close);
  });
}

async function assertPortsAvailable(ports) {
  const occupied = [];
  for (const port of ports) {
    if (await portIsOpen(port)) occupied.push(port);
  }
  if (occupied.length) {
    throw new Error(
      `Puertos E2E ocupados: ${occupied.join(', ')}. No se reutilizarán procesos ajenos.`,
    );
  }
}

async function waitForHttp(url, label, child, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`${label} terminó antes de quedar disponible.`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // El proceso todavía está iniciando.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 300));
  }
  throw new Error(`${label} no respondió en ${url}.`);
}

async function runInsideEmulators() {
  await assertPortsAvailable([3000, 4201]);

  const backendEnvironment = {
    ...process.env,
    APP_ENV: 'development',
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    GCLOUD_PROJECT: projectId,
    FIREBASE_PROJECT_ID: projectId,
    INSTITUTION_ID: 'inst-hospital-italiano',
    CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:4201,http://localhost:4201',
    RATE_LIMIT_MAX_REQUESTS: '1000',
  };

  const seed = spawnNode(join(backendDirectory, 'scripts', 'seed-emulators.js'), [], {
    cwd: backendDirectory,
    env: backendEnvironment,
  });
  await completion(seed, 'La carga de fixtures');

  const backend = spawnNode(join(backendDirectory, 'src', 'server.js'), [], {
    cwd: backendDirectory,
    env: backendEnvironment,
  });
  const angular = spawnNode(
    join(frontendDirectory, 'node_modules', '@angular', 'cli', 'bin', 'ng.js'),
    ['serve', '--configuration', 'e2e', '--host', '127.0.0.1', '--port', '4201'],
  );

  try {
    await Promise.all([
      waitForHttp('http://127.0.0.1:3000/health', 'La API E2E', backend),
      waitForHttp('http://127.0.0.1:4201', 'El frontend E2E', angular, 120_000),
    ]);

    if (process.env.E2E_FORCE_FAILURE === '1') {
      throw new Error('Fallo E2E forzado para verificar restauración y teardown.');
    }

    const playwright = spawnNode(join(frontendDirectory, 'node_modules', 'playwright', 'cli.js'), [
      'test',
    ]);
    await completion(playwright, 'Playwright');
  } finally {
    await Promise.allSettled([terminate(angular), terminate(backend)]);
  }
}

async function runOuter() {
  await assertPortsAvailable([4000, 8080, 9099, 9199, 3000, 4201]);
  await withMaterializedConfigs(managedConfigs, async () => {
    try {
      const firebaseCli = join(
        backendDirectory,
        'node_modules',
        'firebase-tools',
        'lib',
        'bin',
        'firebase.js',
      );
      const command = `"${process.execPath}" scripts/run-e2e.mjs --inside-emulators`;
      const firebase = spawnNode(
        firebaseCli,
        [
          'emulators:exec',
          '--config',
          join(repositoryDirectory, 'firebase.json'),
          '--project',
          projectId,
          '--only',
          'auth,firestore,storage',
          command,
        ],
        { env: { ...process.env, GCLOUD_PROJECT: projectId, FIREBASE_PROJECT_ID: projectId } },
      );
      await completion(firebase, 'Firebase Emulator Suite');
    } finally {
      await Promise.allSettled([...managedChildren].map(terminate));
    }
  });
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  await Promise.allSettled([...managedChildren].map(terminate));
  process.exitCode = signal === 'SIGINT' ? 130 : 143;
}

const isEntryPoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntryPoint) {
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    if (process.argv.includes('--inside-emulators')) {
      await runInsideEmulators();
    } else {
      await runOuter();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
