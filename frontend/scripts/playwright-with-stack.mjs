import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendRoot = path.resolve(frontendRoot, '../backend');
const repoRoot = path.resolve(frontendRoot, '..');

const emulatorEnv = {
  ...process.env,
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  FIREBASE_PROJECT_ID: 'demo-tup-gestion-integral',
  GCLOUD_PROJECT: 'demo-tup-gestion-integral',
  CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:4201',
  HEALTHSITES_API_KEY: 'e2e-healthsites-key',
  PORT: '3000',
};

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      ...options,
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(' ')} exited with ${code}`));
      }
    });
  });
}

function spawnDetached(command, args, options = {}) {
  return spawn(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    detached: false,
    ...options,
  });
}

async function waitForOk(url, attempts = 120, delayMs = 1000) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function seedEmulators() {
  await run('npm', ['run', 'emulators:seed'], {
    cwd: backendRoot,
    env: emulatorEnv,
  });
}

let backendProcess;
let frontendProcess;

async function startStack() {
  await seedEmulators();

  backendProcess = spawnDetached('node', ['src/server.js'], {
    cwd: backendRoot,
    env: emulatorEnv,
  });

  frontendProcess = spawnDetached(
    'npx',
    ['ng', 'serve', '--port', '4201', '--configuration', 'e2e', '--host', '127.0.0.1'],
    { cwd: frontendRoot, env: process.env },
  );

  await waitForOk('http://127.0.0.1:3000/health');
  await waitForOk('http://127.0.0.1:4201/login');
}

function stopStack() {
  for (const child of [frontendProcess, backendProcess]) {
    if (child && !child.killed) {
      child.kill('SIGTERM');
    }
  }
}

let exitCode = 1;

try {
  await startStack();
  await run('npx', ['playwright', 'test'], { cwd: frontendRoot, env: process.env });
  exitCode = 0;
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  stopStack();
  process.exit(exitCode);
}