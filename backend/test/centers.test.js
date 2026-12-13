import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { CenterStore } from '../src/center-store.js';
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
  }
];

const decodedTokens = {
  'admin-a-token': { uid: 'admin-a', email: 'admin-a@example.com', role: 'admin' },
  'staff-a-token': {
    uid: 'staff-a',
    email: 'staff-a@example.com',
    role: 'administrative'
  },
  'admin-b-token': { uid: 'admin-b', email: 'admin-b@example.com', role: 'admin' }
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
    centerStore: new CenterStore([
      {
        id: 'center-b',
        institutionId: 'inst-b',
        name: 'Centro B',
        address: 'Calle B 123',
        city: 'La Plata',
        phone: '',
        email: '',
        services: ['Radiología'],
        active: true,
        ...audit
      }
    ]),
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

test('admin crea y consulta centros internos con ubicación, contacto y servicios', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/centers`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Centro Integral',
      address: 'Av. 7 123',
      city: 'La Plata',
      phone: '+54 221 555-0100',
      email: 'CENTRO@EXAMPLE.COM',
      services: ['Clínica', 'clínica', 'Laboratorio']
    })
  });

  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  assert.equal(created.institutionId, 'inst-a');
  assert.equal(created.email, 'centro@example.com');
  assert.deepEqual(created.services, ['Clínica', 'Laboratorio']);

  const getResponse = await fetch(`${baseUrl}/api/v1/centers/${created.id}`, {
    headers: authHeaders('staff-a-token')
  });
  assert.equal(getResponse.status, 200);
  assert.equal((await getResponse.json()).name, 'Centro Integral');
});

test('staff puede consultar pero no crear centros', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/centers`, {
    method: 'POST',
    headers: { ...authHeaders('staff-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Centro inválido',
      address: 'Av. 1 1',
      city: 'La Plata'
    })
  });
  assert.equal(createResponse.status, 403);

  const listResponse = await fetch(`${baseUrl}/api/v1/centers`, {
    headers: authHeaders('staff-a-token')
  });
  assert.equal(listResponse.status, 200);
  assert.ok((await listResponse.json()).every((center) => center.institutionId === 'inst-a'));
});

test('PATCH conserva campos omitidos y DELETE desactiva el centro', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/centers`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Centro a editar',
      address: 'Calle 10 20',
      city: 'La Plata',
      services: ['Pediatría']
    })
  });
  const created = await createResponse.json();

  const patchResponse = await fetch(`${baseUrl}/api/v1/centers/${created.id}`, {
    method: 'PATCH',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Centro editado' })
  });
  assert.equal(patchResponse.status, 200);
  const patched = await patchResponse.json();
  assert.equal(patched.address, created.address);
  assert.deepEqual(patched.services, ['Pediatría']);

  const deleteResponse = await fetch(`${baseUrl}/api/v1/centers/${created.id}`, {
    method: 'DELETE',
    headers: authHeaders('admin-a-token')
  });
  assert.equal(deleteResponse.status, 200);
  assert.equal((await deleteResponse.json()).active, false);
});

test('rechaza datos inválidos y oculta centros de otra institución', async () => {
  const invalidResponse = await fetch(`${baseUrl}/api/v1/centers`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Centro',
      address: 'Dirección',
      city: 'La Plata',
      email: 'correo-invalido'
    })
  });
  assert.equal(invalidResponse.status, 400);

  const foreignResponse = await fetch(`${baseUrl}/api/v1/centers/center-b`, {
    headers: authHeaders('admin-a-token')
  });
  assert.equal(foreignResponse.status, 404);
});
