import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { InstitutionStore } from '../src/institution-store.js';
import { PatientStore } from '../src/patient-store.js';
import { UserStore } from '../src/user-store.js';

const audit = {
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'system',
  updatedBy: 'system'
};
const users = [
  {
    uid: 'admin-a',
    email: 'admin-a@example.com',
    displayName: 'Admin A',
    role: 'admin',
    status: 'approved',
    active: true,
    institutionId: 'inst-a',
    ...audit
  },
  {
    uid: 'staff-a',
    email: 'staff-a@example.com',
    displayName: 'Staff A',
    role: 'administrative',
    status: 'approved',
    active: true,
    institutionId: 'inst-a',
    ...audit
  },
  {
    uid: 'admin-b',
    email: 'admin-b@example.com',
    displayName: 'Admin B',
    role: 'admin',
    status: 'approved',
    active: true,
    institutionId: 'inst-b',
    ...audit
  },
  {
    uid: 'admin-new',
    email: 'admin-new@example.com',
    displayName: 'Admin New',
    role: 'admin',
    status: 'approved',
    active: true,
    institutionId: null,
    ...audit
  }
];
const institutions = [
  {
    id: 'inst-a',
    name: 'Institución A',
    address: 'Calle A 123',
    phone: '+54 221 555-0101',
    email: 'contacto-a@example.com',
    active: true,
    openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
    ...audit
  },
  {
    id: 'inst-b',
    name: 'Institución B',
    address: 'Calle B 456',
    phone: '+54 221 555-0202',
    email: 'contacto-b@example.com',
    active: true,
    openingHours: [],
    ...audit
  }
];
const decodedTokens = {
  'admin-a-token': { uid: 'admin-a', email: 'admin-a@example.com', role: 'admin' },
  'staff-a-token': {
    uid: 'staff-a',
    email: 'staff-a@example.com',
    role: 'administrative'
  },
  'admin-b-token': { uid: 'admin-b', email: 'admin-b@example.com', role: 'admin' },
  'admin-new-token': { uid: 'admin-new', email: 'admin-new@example.com', role: 'admin' }
};

let baseUrl;
let server;

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

before(async () => {
  const app = createApp(new PatientStore(), {
    verifyIdToken: async (token) => {
      if (!decodedTokens[token]) throw new Error('Token inválido');
      return decodedTokens[token];
    },
    userStore: new UserStore(users),
    institutionStore: new InstitutionStore(institutions),
    deploymentInstitutionId: 'inst-a',
    healthsitesService: { getHealthsites: async () => [] }
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test('GET exige autenticación y permite usuarios aprobados con institución', async () => {
  assert.equal((await fetch(`${baseUrl}/api/v1/institutions/me`)).status, 401);
  const response = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    headers: authHeaders('staff-a-token')
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).id, 'inst-a');
});

test('PATCH está restringido a administradores', async () => {
  const response = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    method: 'PATCH',
    headers: { ...authHeaders('staff-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Sin permiso' })
  });
  assert.equal(response.status, 403);
});

test('persiste y recupera contacto y múltiples horarios', async () => {
  const payload = {
    name: 'Institución A actualizada',
    address: 'Avenida Siempre Viva 742',
    phone: '+54 221 555-0199',
    email: 'CONTACTO@INSTITUCION-A.EXAMPLE',
    openingHours: [
      { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
      { dayOfWeek: 1, startTime: '13:00', endTime: '18:00' },
      { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' }
    ]
  };
  const patchedResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    method: 'PATCH',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  assert.equal(patchedResponse.status, 200);
  assert.equal((await patchedResponse.json()).email, 'contacto@institucion-a.example');

  const recoveredResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    headers: authHeaders('admin-a-token')
  });
  const recovered = await recoveredResponse.json();
  assert.equal(recovered.address, payload.address);
  assert.equal(recovered.phone, payload.phone);
  assert.deepEqual(recovered.openingHours, payload.openingHours);
});

test('rechaza contactos, horarios y propiedades inválidas', async () => {
  const invalidPatches = [
    { name: 'A' },
    { name: null },
    { name: 123 },
    { name: {} },
    { name: [] },
    { address: 'X' },
    { phone: 'abc' },
    { email: 'correo-invalido' },
    { openingHours: null },
    { openingHours: 'lunes 08:00-12:00' },
    { openingHours: {} },
    { openingHours: [{ dayOfWeek: '1', startTime: '08:00', endTime: '12:00' }] },
    { openingHours: [{ dayOfWeek: 1, startTime: 800, endTime: '12:00' }] },
    { openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: 1200 }] },
    { openingHours: [{ dayOfWeek: 1, startTime: '12:00', endTime: '08:00' }] },
    {
      openingHours: [
        { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 2, startTime: '11:59', endTime: '14:00' }
      ]
    },
    { unexpected: true }
  ];
  for (const payload of invalidPatches) {
    const response = await fetch(`${baseUrl}/api/v1/institutions/me`, {
      method: 'PATCH',
      headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.equal(response.status, 400);
  }
});

test('un PATCH inválido no modifica datos institucionales existentes', async () => {
  const beforeResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    headers: authHeaders('admin-a-token')
  });
  assert.equal(beforeResponse.status, 200);
  const before = await beforeResponse.json();

  const invalidResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    method: 'PATCH',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Este nombre no debe persistirse',
      openingHours: null
    })
  });
  assert.equal(invalidResponse.status, 400);

  const afterResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    headers: authHeaders('admin-a-token')
  });
  assert.equal(afterResponse.status, 200);
  assert.deepEqual(await afterResponse.json(), before);
});

test('permite días sin atención', async () => {
  const response = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    method: 'PATCH',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ openingHours: [] })
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).openingHours, []);
});

test('impide acceder a otra institución del deployment', async () => {
  const response = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    headers: authHeaders('admin-b-token')
  });
  assert.equal(response.status, 403);
});

test('asocia el deployment sólo cuando el usuario no tiene institución', async () => {
  const response = await fetch(`${baseUrl}/api/v1/users/me`, {
    headers: authHeaders('admin-new-token')
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).institutionId, 'inst-a');
});
