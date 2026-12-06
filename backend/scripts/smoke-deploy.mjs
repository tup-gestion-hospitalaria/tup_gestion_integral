const baseUrl = (process.env.BASE_URL ?? process.argv[2] ?? '').replace(/\/$/, '');

if (!baseUrl) {
  console.error('Uso: BASE_URL=https://example.onrender.com node scripts/smoke-deploy.mjs');
  process.exit(2);
}

async function probe(path) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { Accept: 'application/json' }
  });
  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { path, status: response.status, body };
}

const checks = ['/live', '/ready'];
const results = [];

for (const path of checks) {
  results.push(await probe(path));
}

const failed = results.filter(
  (result) => result.status !== 200 || result.body?.status !== 'ok'
);

if (failed.length) {
  console.error('Deploy smoke failed:', JSON.stringify(failed, null, 2));
  process.exit(1);
}

console.log(
  `Deploy smoke passed for ${baseUrl} (${checks.map((path) => path).join(', ')})`
);