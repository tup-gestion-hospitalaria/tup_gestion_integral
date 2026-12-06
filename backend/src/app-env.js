const ALLOWED = new Set(['development', 'staging', 'production']);

export function getAppEnv() {
  const value = process.env.APP_ENV?.trim();
  if (value && ALLOWED.has(value)) {
    return value;
  }
  return 'development';
}