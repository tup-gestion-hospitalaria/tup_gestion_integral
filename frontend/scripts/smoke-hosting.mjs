import {
  HostingSmokeError,
  validateFirebaseAuthentication,
  waitForHostingDeployment,
} from './hosting-smoke.mjs';

try {
  const result = await waitForHostingDeployment({
    baseUrl: process.env.WEB_BASE_URL,
    expectedCommitSha: process.env.EXPECTED_COMMIT_SHA,
    expectedAppEnv: process.env.EXPECTED_APP_ENV,
    attempts: readPositiveInteger(process.env.SMOKE_MAX_ATTEMPTS, 30),
    delayMs: readPositiveInteger(process.env.SMOKE_RETRY_DELAY_MS, 10_000),
  });
  const authentication = await validateFirebaseAuthentication({
    firebaseWebApiKey: process.env.FIREBASE_WEB_API_KEY,
    email: process.env.SMOKE_USER_EMAIL,
    password: process.env.SMOKE_USER_PASSWORD,
  });
  console.log(
    JSON.stringify({
      status: 'passed',
      baseUrl: process.env.WEB_BASE_URL,
      commitSha: process.env.EXPECTED_COMMIT_SHA,
      appEnv: process.env.EXPECTED_APP_ENV,
      attemptsUsed: result.attemptsUsed,
      authentication,
    }),
  );
} catch (error) {
  console.error(
    error instanceof HostingSmokeError ? error.message : 'Falló la validación de Firebase Hosting.',
  );
  process.exitCode = 1;
}

function readPositiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
