import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

import { parseDeploymentConfig, renderEnvironmentModule } from '../scripts/deploy-config.mjs';
import {
  HostingSmokeError,
  validateFirebaseAuthentication,
  waitForHostingDeployment,
} from '../scripts/hosting-smoke.mjs';

const sha = '1234567890abcdef1234567890abcdef12345678';

test('staging rechaza Firebase o API de producción', () => {
  assert.throws(
    () => parseDeploymentConfig(deployEnvironment('tup-gestion-integral')),
    /Firebase de producción/,
  );

  const environment = deployEnvironment('tup-gestion-integral-staging');
  environment.BACKEND_API_URL = 'https://tup-gestion-integral.onrender.com/api';
  assert.throws(() => parseDeploymentConfig(environment), /API Render de producción/);
});

test('materializa una configuración aislada sin perder campos', () => {
  const config = parseDeploymentConfig(deployEnvironment('tup-gestion-integral-staging'));
  const moduleText = renderEnvironmentModule(config);
  assert.match(moduleText, /tup-gestion-integral-staging/);
  assert.match(moduleText, /gestion-hospitalaria-api-staging/);
  assert.doesNotMatch(moduleText, /tup-gestion-integral\.onrender\.com/);
});

test('rechaza diferencias entre la API key del bundle y la usada por el smoke', () => {
  const environment = deployEnvironment('tup-gestion-integral-staging');
  environment.FIREBASE_WEB_API_KEY = 'different-public-api-key';

  assert.throws(() => parseDeploymentConfig(environment), /no coincide/);
});

test('Hosting espera el SHA exacto y valida el HTML publicado', async () => {
  const responses = [
    jsonResponse(200, {
      commitSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      appEnv: 'staging',
    }),
    jsonResponse(200, { commitSha: sha, appEnv: 'staging' }),
    textResponse(200, '<html><app-root></app-root></html>'),
  ];
  const result = await waitForHostingDeployment({
    baseUrl: 'https://staging.web.app',
    expectedCommitSha: sha,
    expectedAppEnv: 'staging',
    attempts: 2,
    delayMs: 1,
    sleep: async () => {},
    fetchImplementation: async () => responses.shift(),
  });
  assert.equal(result.attemptsUsed, 2);
});

test('Hosting no acepta una versión anterior como falso positivo', async () => {
  await assert.rejects(
    waitForHostingDeployment({
      baseUrl: 'https://staging.web.app',
      expectedCommitSha: sha,
      expectedAppEnv: 'staging',
      attempts: 1,
      fetchImplementation: async () =>
        jsonResponse(200, {
          commitSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          appEnv: 'staging',
        }),
    }),
    (error) => {
      assert.ok(error instanceof HostingSmokeError);
      assert.match(error.message, /no publicó/);
      return true;
    },
  );
});

test('Hosting valida un inicio de sesión Firebase real sin devolver el token', async () => {
  let request;
  const result = await validateFirebaseAuthentication({
    firebaseWebApiKey: 'staging-public-api-key',
    email: 'smoke@example.test',
    password: 'not-a-real-password',
    fetchImplementation: async (url, options) => {
      request = { url, options };
      return jsonResponse(200, { idToken: 'sensitive-token' });
    },
  });

  assert.deepEqual(result, { authenticated: true, httpStatus: 200 });
  assert.match(request.url, /accounts:signInWithPassword\?key=/);
  assert.equal(request.options.method, 'POST');
  assert.doesNotMatch(JSON.stringify(result), /sensitive-token/);
});

test('Hosting falla cuando Firebase rechaza la API key', async () => {
  await assert.rejects(
    validateFirebaseAuthentication({
      firebaseWebApiKey: 'invalid-public-api-key',
      email: 'smoke@example.test',
      password: 'not-a-real-password',
      fetchImplementation: async () => jsonResponse(400, { error: 'API_KEY_INVALID' }),
    }),
    /HTTP 400/,
  );
});

test('los workflows pre-merge despliegan 19-deploy sólo en staging', async () => {
  const hostingWorkflow = await readFile(
    new URL('../../.github/workflows/deploy-hosting.yml', import.meta.url),
    'utf8',
  );
  const renderWorkflow = await readFile(
    new URL('../../.github/workflows/deploy-smoke.yml', import.meta.url),
    'utf8',
  );
  const rollbackWorkflow = await readFile(
    new URL('../../.github/workflows/validate-staging-rollback.yml', import.meta.url),
    'utf8',
  );

  for (const workflow of [hostingWorkflow, renderWorkflow]) {
    assert.match(workflow, /branches:\s+\- 19-deploy\s+\- develop\s+\- main/);
    assert.match(workflow, /DEPLOY_SHA: \$\{\{ github\.sha \}\}/);
    assert.match(workflow, /DEPLOY_ENV: \$\{\{ github\.ref_name == 'main'/);
    assert.doesNotMatch(workflow, /pull_request_target:/);
    assert.match(workflow, /set -o pipefail\s+npm run smoke:/);
  }

  assert.match(hostingWorkflow, /google-github-actions\/auth@v3/);
  assert.match(hostingWorkflow, /--only firestore --non-interactive/);
  assert.match(hostingWorkflow, /EXPECTED_BACKEND_API_URL: \$\{\{ vars\.BACKEND_API_URL \}\}/);
  assert.match(
    hostingWorkflow,
    /EXPECTED_FIREBASE_WEB_API_KEY: \$\{\{ secrets\.FIREBASE_WEB_API_KEY \}\}/,
  );
  assert.match(
    hostingWorkflow,
    /FIREBASE_WEB_CONFIG_JSON: \$\{\{ secrets\.FIREBASE_WEB_CONFIG_JSON \}\}/,
  );
  assert.doesNotMatch(
    hostingWorkflow,
    /FIREBASE_WEB_CONFIG_JSON: \$\{\{ vars\.FIREBASE_WEB_CONFIG_JSON \}\}/,
  );
  assert.match(hostingWorkflow, /EXPECTED_COMMIT_SHA: \$\{\{ env\.DEPLOY_SHA \}\}/);
  assert.match(hostingWorkflow, /SMOKE_USER_EMAIL: \$\{\{ secrets\.SMOKE_USER_EMAIL \}\}/);
  assert.match(hostingWorkflow, /\[skip hosting\]/);
  assert.match(hostingWorkflow, /github\.event_name != 'push'/);
  assert.match(renderWorkflow, /paths:\s+[\s\S]*- "backend\/\*\*"/);
  assert.match(
    renderWorkflow,
    /VALIDATION_SHA: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.expected_commit_sha \|\| github\.sha \}\}/,
  );
  assert.match(renderWorkflow, /EXPECTED_COMMIT_SHA: \$\{\{ env\.VALIDATION_SHA \}\}/);
  assert.match(
    renderWorkflow,
    /if: github\.event_name == 'workflow_dispatch' && inputs\.run_gi25_smoke && github\.ref_name == 'develop' && env\.DEPLOY_ENV == 'staging'/,
  );
  assert.match(
    renderWorkflow,
    /GI25_SMOKE_ADMIN_EMAIL: \$\{\{ secrets\.GI25_SMOKE_ADMIN_EMAIL \}\}/,
  );
  assert.match(
    renderWorkflow,
    /GI25_SMOKE_ADMIN_PASSWORD: \$\{\{ secrets\.GI25_SMOKE_ADMIN_PASSWORD \}\}/,
  );
  assert.match(rollbackWorkflow, /environment: staging/);
  assert.match(rollbackWorkflow, /expected_commit_sha/);
  assert.match(rollbackWorkflow, /branches:\s+[\s\S]*- 19-deploy/);
  assert.match(rollbackWorkflow, /docs\/evidence\/GI-19-rollback-request\.json/);
  assert.match(rollbackWorkflow, /\^\[0-9a-f\]\{40\}\$/);
  assert.match(rollbackWorkflow, /needs\.prepare\.outputs\.expected_commit_sha/);
  assert.match(rollbackWorkflow, /SMOKE_HEALTHSITES: "true"/);
  assert.match(rollbackWorkflow, /npm run smoke:hosting/);
  assert.doesNotMatch(rollbackWorkflow, /firebase deploy|deploys create|deploy hook/i);
});

test('los templates no versionan una configuración Firebase real', async () => {
  const templates = await Promise.all([
    readFile(new URL('../src/environments/environment.example.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/environments/environment.development.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/environments/environment.staging.ts', import.meta.url), 'utf8'),
  ]);

  for (const template of templates) {
    assert.doesNotMatch(template, /AIza[0-9A-Za-z_-]+/);
    assert.match(template, /replace-with-/);
  }
});

test('el materializador crea el environment canónico requerido por Angular', async () => {
  const materializer = await readFile(
    new URL('../scripts/materialize-deploy-environment.mjs', import.meta.url),
    'utf8',
  );

  assert.match(materializer, /canonicalTarget/);
  assert.match(materializer, /writeFile\(canonicalTarget, renderedEnvironment/);
  assert.match(materializer, /writeFile\(stagingTarget, renderedEnvironment/);
});

function deployEnvironment(projectId) {
  return {
    APP_ENV: 'staging',
    BACKEND_API_URL: 'https://gestion-hospitalaria-api-staging.onrender.com/api',
    FIREBASE_WEB_API_KEY: 'staging-public-api-key',
    FIREBASE_WEB_CONFIG_JSON: JSON.stringify({
      apiKey: 'staging-public-api-key',
      authDomain: `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: `${projectId}.firebasestorage.app`,
      messagingSenderId: '123456789',
      appId: '1:123456789:web:abcdef',
    }),
  };
}

function jsonResponse(status, body) {
  return { status, json: async () => body, text: async () => JSON.stringify(body) };
}

function textResponse(status, body) {
  return { status, json: async () => null, text: async () => body };
}
