const ALLOWED = new Set(['development', 'staging', 'production']);

export function getAppEnv(environment = process.env) {
  const value = environment.APP_ENV?.trim();
  if (value && ALLOWED.has(value)) {
    return value;
  }
  return 'development';
}
