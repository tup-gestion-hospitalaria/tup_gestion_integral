import { getAppEnv } from './app-env.js';

const UNKNOWN = 'unknown';

export function getDeployMetadata(environment = process.env) {
  return {
    commitSha: firstText(
      environment.RENDER_GIT_COMMIT,
      environment.GIT_COMMIT_SHA,
      environment.COMMIT_SHA
    ),
    branch: firstText(environment.RENDER_GIT_BRANCH, environment.GIT_BRANCH),
    appEnv: getAppEnv(environment)
  };
}

function firstText(...values) {
  const value = values.find(
    (candidate) => typeof candidate === 'string' && candidate.trim()
  );
  return value?.trim() ?? UNKNOWN;
}
