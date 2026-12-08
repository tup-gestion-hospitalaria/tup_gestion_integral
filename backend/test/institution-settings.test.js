import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { createDefaultSchedule } from '../src/institution-settings-schema.js';
import { PatientStore } from '../src/patient-store.js';
import { UserStore } from '../src/user-store.js';

let baseUrl;
let server;

const decodedTokens = {
  'admin-token': {
    uid: 'admin-1',
    email: 'admin@hospital.com',
    name: 'Admin Hospital',
    role: 'admin'
  },
  'approved-user-token': {
    uid: 'user-approved-1',
    email: 'doctor@hospital.com',
    name: 'Dr. López',
    role: 'user'
  },
  'pending-user-token': {
    uid: 'user-pending-1',
    email: 'pendiente@hospital.com',
    name: 'Usuario Pendiente',
    role: null
  }
};

function buildValidPayload(overrides = {}) {
  const schedule = createDefaultSchedule();
  schedule.monday = {
    enabled: true,
    slots: [
      { open: '08:00', close: '12:00' },
      { open: '12:00', close: '16:00' }
    ]
  };
  schedule.wednesday = {
    enabled: true,
    slots: [{ open: '09:00', close: '17:00' }]
  };

  return {
    name: 'Hospital Municipal Central',
    address: 'Av. San Martín 1250',
    phone: '+54 11 4555-1234',
    email: 'Contacto@Hospital.gob.ar',
    schedule,
    ...overrides
  };
}

before(async () => {
  const userStore = new UserStore([
    {
      uid: 'admin-1',
      email: 'admin@hospital.com',
      displayName: 'Admin Hospital',
      photoUrl: null,
      role: 'admin',
      status: 'approved',
      active: true
    },
    {
      uid: 'user-approved-1',
      email: 'doctor@hospital.com',
      displayName: 'Dr. López',
      photoUrl: null,
      role: 'user',
      status: 'approved',
      active: true
    },
    {
      uid: 'user-pending-1',
      email: 'pendiente@hospital.com',
      displayName: 'Usuario Pendiente',
      photoUrl: null,
      role: null,
      status: 'pending',
      active: false
    }
  ]);

  const app = createApp(new PatientStore(), {
    userStore,
    verifyIdToken: async (token) => {
      const decoded = decodedTokens[token];
      if (!decoded) {
        throw new Error('Token inválido');
      }
      return decoded;
    },
    silentLogs: true
  });

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/v1/settings/institution rechaza no autenticados (401) y pendientes (403)', async () => {
  const unauth = await fetch(`${baseUrl}/api/v1/settings/institution`);
  assert.equal(unauth.status, 401);

  const pending = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    headers: { Authorization: 'Bearer pending-user-token' }
  });
  assert.equal(pending.status, 403);
});

test('GET /api/v1/settings/institution permite a usuario aprobado consultar valores iniciales', async () => {
  const res = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    headers: { Authorization: 'Bearer approved-user-token' }
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.id, 'default');
  assert.equal(body.configured, false);
  assert.equal(body.schedule.monday.enabled, false);
  assert.deepEqual(body.schedule.monday.slots, []);
});

test('PUT /api/v1/settings/institution rechaza usuarios no admin (403)', async () => {
  const res = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer approved-user-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildValidPayload())
  });
  assert.equal(res.status, 403);
});

test('PUT /api/v1/settings/institution valida franjas horarias (apertura < cierre y sin solapamientos)', async () => {
  const invertedSchedule = createDefaultSchedule();
  invertedSchedule.monday = {
    enabled: true,
    slots: [{ open: '14:00', close: '14:00' }]
  };
  const invertedRes = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer admin-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildValidPayload({ schedule: invertedSchedule }))
  });
  assert.equal(invertedRes.status, 400);

  const overlappingSchedule = createDefaultSchedule();
  overlappingSchedule.tuesday = {
    enabled: true,
    slots: [
      { open: '08:00', close: '13:00' },
      { open: '12:30', close: '16:00' }
    ]
  };
  const overlapRes = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer admin-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildValidPayload({ schedule: overlappingSchedule }))
  });
  assert.equal(overlapRes.status, 400);

  const emptyEnabledSchedule = createDefaultSchedule();
  emptyEnabledSchedule.friday = { enabled: true, slots: [] };
  const emptyRes = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer admin-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildValidPayload({ schedule: emptyEnabledSchedule }))
  });
  assert.equal(emptyRes.status, 400);
});

test('PUT /api/v1/settings/institution guarda configuración válida y persiste en GET', async () => {
  const putRes = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    method: 'PUT',
    headers: {
      Authorization: 'Bearer admin-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(buildValidPayload())
  });
  assert.equal(putRes.status, 200);
  const saved = await putRes.json();
  assert.equal(saved.name, 'Hospital Municipal Central');
  assert.equal(saved.email, 'contacto@hospital.gob.ar');
  assert.equal(saved.configured, true);
  assert.equal(saved.updatedBy, 'admin-1');
  assert.equal(saved.schedule.monday.slots.length, 2);

  const getRes = await fetch(`${baseUrl}/api/v1/settings/institution`, {
    headers: { Authorization: 'Bearer approved-user-token' }
  });
  assert.equal(getRes.status, 200);
  const fetched = await getRes.json();
  assert.equal(fetched.name, 'Hospital Municipal Central');
  assert.equal(fetched.schedule.wednesday.enabled, true);
});
