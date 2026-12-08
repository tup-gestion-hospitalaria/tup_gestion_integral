import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DeploySmokeError,
  validateAuthenticatedHealthsites,
  validateHealthsitesPayload,
  waitForApiDeployment
} from '../src/deploy-smoke.js';

const expectedSha = '1234567890abcdef1234567890abcdef12345678';
const previousSha = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

test('espera hasta observar el SHA exacto y recién entonces valida readiness', async () => {
  const requests = [];
  const responses = [
    jsonResponse(200, deployBody(previousSha)),
    jsonResponse(200, deployBody(expectedSha)),
    jsonResponse(200, deployBody(expectedSha))
  ];

  const result = await waitForApiDeployment({
    baseUrl: 'https://api.example.test',
    expectedCommitSha: expectedSha,
    expectedAppEnv: 'staging',
    attempts: 2,
    delayMs: 1,
    sleep: async () => {},
    fetchImplementation: async (url) => {
      requests.push(url);
      return responses.shift();
    }
  });

  assert.equal(result.attemptsUsed, 2);
  assert.deepEqual(requests, [
    'https://api.example.test/live',
    'https://api.example.test/live',
    'https://api.example.test/ready'
  ]);
});

test('no acepta un deploy anterior sano como falso positivo', async () => {
  await assert.rejects(
    waitForApiDeployment({
      baseUrl: 'https://api.example.test',
      expectedCommitSha: expectedSha,
      attempts: 2,
      delayMs: 1,
      sleep: async () => {},
      fetchImplementation: async () => jsonResponse(200, deployBody(previousSha))
    }),
    (error) => {
      assert.ok(error instanceof DeploySmokeError);
      assert.match(error.message, /no alcanzó el SHA esperado/);
      assert.doesNotMatch(error.message, new RegExp(expectedSha));
      return true;
    }
  );
});

test('autentica con Firebase y valida código y estructura de Healthsites', async () => {
  const calls = [];
  const result = await validateAuthenticatedHealthsites({
    baseUrl: 'https://api.example.test',
    firebaseWebApiKey: 'public-web-api-key',
    email: 'smoke@example.test',
    password: 'do-not-log-this',
    fetchImplementation: async (url, options) => {
      calls.push({ url, options });
      if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
        return jsonResponse(200, { idToken: 'ephemeral-id-token' });
      }
      return jsonResponse(200, [validHealthsite()]);
    }
  });

  assert.deepEqual(result, { status: 200, count: 1 });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer ephemeral-id-token');
});

test('rechaza HTTP no exitoso y payloads inválidos de Healthsites', async () => {
  await assert.rejects(
    validateAuthenticatedHealthsites({
      baseUrl: 'https://api.example.test',
      firebaseWebApiKey: 'public-web-api-key',
      email: 'smoke@example.test',
      password: 'secret-password',
      fetchImplementation: async (url) =>
        url.startsWith('https://identitytoolkit.googleapis.com/')
          ? jsonResponse(200, { idToken: 'token' })
          : jsonResponse(502, { code: 'HEALTHSITES_UNAVAILABLE' })
    }),
    /HTTP 502 \(HEALTHSITES_UNAVAILABLE\)/
  );

  assert.throws(
    () => validateHealthsitesPayload([{ ...validHealthsite(), name: '' }]),
    /\.name no es texto válido/
  );
  assert.throws(() => validateHealthsitesPayload([]), /al menos 1/);
});

test('los errores de autenticación no exponen email, contraseña ni token', async () => {
  const email = 'private@example.test';
  const password = 'super-secret-password';
  await assert.rejects(
    validateAuthenticatedHealthsites({
      baseUrl: 'https://api.example.test',
      firebaseWebApiKey: 'public-web-api-key',
      email,
      password,
      fetchImplementation: async () =>
        jsonResponse(400, { error: { message: 'INVALID_PASSWORD' } })
    }),
    (error) => {
      assert.doesNotMatch(error.message, new RegExp(email));
      assert.doesNotMatch(error.message, new RegExp(password));
      return true;
    }
  );
});

function deployBody(commitSha) {
  return {
    status: 'ok',
    deploy: { commitSha, branch: 'develop', appEnv: 'staging' }
  };
}

function validHealthsite() {
  return {
    id: 'healthsite-1',
    name: 'Hospital de prueba',
    city: 'La Plata',
    address: 'Calle 1',
    type: 'hospital',
    latitude: -34.9,
    longitude: -57.95,
    googleMapsUrl: 'https://www.google.com/maps?q=-34.9,-57.95'
  };
}

function jsonResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body
  };
}
