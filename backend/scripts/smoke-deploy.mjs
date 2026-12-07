import {
  DeploySmokeError,
  validateAuthenticatedHealthsites,
  waitForApiDeployment
} from '../src/deploy-smoke.js';

const baseUrl = process.env.BASE_URL ?? process.argv[2] ?? '';
const expectedCommitSha = process.env.EXPECTED_COMMIT_SHA ?? process.argv[3] ?? '';
const expectedAppEnv = process.env.EXPECTED_APP_ENV;

try {
  const deployment = await waitForApiDeployment({
    baseUrl,
    expectedCommitSha,
    expectedAppEnv,
    attempts: readPositiveInteger(process.env.SMOKE_MAX_ATTEMPTS, 40),
    delayMs: readPositiveInteger(process.env.SMOKE_RETRY_DELAY_MS, 15_000)
  });

  let healthsites = null;
  if (process.env.SMOKE_HEALTHSITES === 'true') {
    healthsites = await validateAuthenticatedHealthsites({
      baseUrl,
      firebaseWebApiKey: process.env.FIREBASE_WEB_API_KEY,
      email: process.env.SMOKE_USER_EMAIL,
      password: process.env.SMOKE_USER_PASSWORD,
      minimumResults: readPositiveInteger(process.env.MIN_HEALTHSITES_RESULTS, 1)
    });
  }

  console.log(
    JSON.stringify({
      status: 'passed',
      baseUrl,
      commitSha: expectedCommitSha,
      appEnv: expectedAppEnv ?? null,
      attemptsUsed: deployment.attemptsUsed,
      healthsites
    })
  );
} catch (error) {
  const message =
    error instanceof DeploySmokeError ? error.message : 'Falló el smoke post-deploy.';
  console.error(message);
  process.exitCode = 1;
}

function readPositiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
