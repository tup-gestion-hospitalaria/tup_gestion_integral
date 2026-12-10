import { validateStagingAppointments } from '../src/appointment-staging-smoke.js';
import { DeploySmokeError, waitForApiDeployment } from '../src/deploy-smoke.js';

const baseUrl = process.env.BASE_URL ?? '';
const expectedCommitSha = process.env.EXPECTED_COMMIT_SHA ?? '';

try {
  const deployment = await waitForApiDeployment({
    baseUrl,
    expectedCommitSha,
    expectedAppEnv: 'staging',
    attempts: 1,
    delayMs: 1
  });
  const result = await validateStagingAppointments({
    baseUrl,
    firebaseWebApiKey: process.env.FIREBASE_WEB_API_KEY,
    email: process.env.SMOKE_USER_EMAIL,
    password: process.env.SMOKE_USER_PASSWORD,
    runId: process.env.GITHUB_RUN_ID
  });

  console.log(
    JSON.stringify({
      status: 'passed',
      commitSha: expectedCommitSha,
      appEnv: 'staging',
      attemptsUsed: deployment.attemptsUsed,
      ...result
    })
  );
} catch (error) {
  console.error(
    error instanceof DeploySmokeError ? error.message : 'Falló el smoke funcional GI-25.'
  );
  process.exitCode = 1;
}
