import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getDeployMetadata } from '../src/deploy-metadata.js';

test('usa metadatos nativos de Render para identificar el deploy', () => {
  assert.deepEqual(
    getDeployMetadata({
      RENDER_GIT_COMMIT: '1234567890abcdef1234567890abcdef12345678',
      RENDER_GIT_BRANCH: 'develop',
      APP_ENV: 'staging'
    }),
    {
      commitSha: '1234567890abcdef1234567890abcdef12345678',
      branch: 'develop',
      appEnv: 'staging'
    }
  );
});

test('usa fallbacks seguros fuera de Render', () => {
  assert.deepEqual(getDeployMetadata({}), {
    commitSha: 'unknown',
    branch: 'unknown',
    appEnv: 'development'
  });
});
