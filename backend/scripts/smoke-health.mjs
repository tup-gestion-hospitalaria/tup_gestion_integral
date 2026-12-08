import { createApp } from '../src/app.js';
import { PatientStore } from '../src/patient-store.js';

const app = createApp(new PatientStore(), {
  readinessCheck: async () => true
});
const server = app.listen(0);

await new Promise((resolve) => server.once('listening', resolve));

const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

for (const path of ['/health', '/live', '/ready']) {
  const response = await fetch(`${base}${path}`);
  const body = await response.json();
  if (response.status !== 200 || body.status !== 'ok') {
    console.error(`Smoke check failed for ${path}:`, response.status, body);
    server.close();
    process.exit(1);
  }
}

server.close();
console.log('Smoke check passed: GET /health, /live, /ready');