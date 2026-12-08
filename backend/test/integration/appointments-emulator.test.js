import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { startServer } from '../../src/start-server.js';
import { resetAndSeedEmulators } from '../support/emulators.js';
import { headersFor as buildHeaders, signIn } from '../support/referral-emulator-helpers.js';

let baseUrl;
let server;
const tokens = new Map();

function headersFor(role, extra = {}) {
  return buildHeaders(tokens, role, extra);
}

before(async () => {
  process.env.INSTITUTION_ID = 'inst-hospital-italiano';
  await resetAndSeedEmulators();

  tokens.set('admin', await signIn('admin@example.test', 'Admin1234!'));

  const started = await startServer({ host: '127.0.0.1', port: 0 });
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

describe('appointments emulator', { concurrency: false }, () => {
  test('dos altas simultáneas no pueden ocupar el mismo horario', async () => {
    const specialtyResponse = await fetch(`${baseUrl}/api/v1/specialties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headersFor('admin')
      },
      body: JSON.stringify({ name: `Esp-${Date.now()}` })
    });
    assert.equal(specialtyResponse.status, 201);
    const specialty = await specialtyResponse.json();

    const professionalResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headersFor('admin')
      },
      body: JSON.stringify({
        firstName: 'Juan',
        lastName: 'Pérez',
        licenseNumber: `LIC-${Date.now()}`,
        email: `juan-${Date.now()}@example.test`,
        phone: '',
        specialtyIds: [specialty.id],
        userId: null,
        availability: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }]
      })
    });
    assert.equal(professionalResponse.status, 201);
    const professional = await professionalResponse.json();

    const payload = {
      professionalId: professional.id,
      patientId: 'patient-1',
      startsAt: '2025-02-03T14:00:00.000Z',
      endsAt: '2025-02-03T14:30:00.000Z',
      reason: 'Control',
      notes: null
    };

    const [first, second] = await Promise.all([
      fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headersFor('admin')
        },
        body: JSON.stringify(payload)
      }),
      fetch(`${baseUrl}/api/v1/appointments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headersFor('admin')
        },
        body: JSON.stringify(payload)
      })
    ]);

    const statuses = [first.status, second.status].sort();
    assert.deepEqual(statuses, [201, 409]);
  });
});