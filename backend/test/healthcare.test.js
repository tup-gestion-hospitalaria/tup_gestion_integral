import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { PatientStore } from '../src/patient-store.js';
import { UserStore } from '../src/user-store.js';

const institutionHours = [
  { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
  { dayOfWeek: 2, startTime: '08:00', endTime: '18:00' }
];

const users = [
  {
    uid: 'admin-a',
    email: 'admin-a@example.com',
    displayName: 'Admin A',
    photoUrl: null,
    role: 'admin',
    status: 'approved',
    active: true,
    institutionId: 'inst-a',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  },
  {
    uid: 'admin-b',
    email: 'admin-b@example.com',
    displayName: 'Admin B',
    photoUrl: null,
    role: 'admin',
    status: 'approved',
    active: true,
    institutionId: 'inst-b',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  },
  {
    uid: 'user-a',
    email: 'user-a@example.com',
    displayName: 'User A',
    photoUrl: null,
    role: 'user',
    status: 'approved',
    active: true,
    institutionId: 'inst-a',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  },
  {
    uid: 'admin-new',
    email: 'admin-new@example.com',
    displayName: 'Admin Nuevo',
    photoUrl: null,
    role: 'admin',
    status: 'approved',
    active: true,
    institutionId: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  }
];

const institutions = [
  {
    id: 'inst-a',
    name: 'Institución A',
    active: true,
    openingHours: institutionHours,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'admin-a',
    updatedBy: 'admin-a'
  },
  {
    id: 'inst-b',
    name: 'Institución B',
    active: true,
    openingHours: institutionHours,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'admin-b',
    updatedBy: 'admin-b'
  }
];

let baseUrl;
let server;

const decodedTokens = {
  'admin-a-token': { uid: 'admin-a', email: 'admin-a@example.com', role: 'admin' },
  'admin-b-token': { uid: 'admin-b', email: 'admin-b@example.com', role: 'admin' },
  'admin-new-token': { uid: 'admin-new', email: 'admin-new@example.com', role: 'admin' },
  'user-a-token': { uid: 'user-a', email: 'user-a@example.com', role: 'user' }
};

async function verifyIdToken(token) {
  const decodedToken = decodedTokens[token];
  if (!decodedToken) {
    throw new Error('Token inválido');
  }
  return decodedToken;
}

function authHeaders(tokenKey) {
  return { Authorization: `Bearer ${tokenKey}` };
}

before(async () => {
  const { InstitutionStore } = await import('../src/institution-store.js');
  const { SpecialtyStore } = await import('../src/specialty-store.js');
  const { ProfessionalStore } = await import('../src/professional-store.js');

  const app = createApp(new PatientStore(), {
    verifyIdToken,
    userStore: new UserStore(users),
    institutionStore: new InstitutionStore(institutions),
    specialtyStore: new SpecialtyStore(),
    professionalStore: new ProfessionalStore(),
    deploymentInstitutionId: 'inst-a',
    healthsitesService: {
      getHealthsites: async () => []
    }
  });

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test('el usuario sin rol admin no puede crear profesionales', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('user-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      firstName: 'Ana',
      lastName: 'Lopez',
      licenseNumber: 'MAT-1',
      email: 'ana@example.com',
      phone: '',
      specialtyIds: [],
      userId: null,
      availability: []
    })
  });

  assert.equal(response.status, 403);
});

test('el admin crea especialidad y profesional dentro del horario institucional', async () => {
  const specialtyResponse = await fetch(`${baseUrl}/api/v1/specialties`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ name: 'Cardiología' })
  });

  assert.equal(specialtyResponse.status, 201);
  const specialty = await specialtyResponse.json();

  const createResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      firstName: 'Ana',
      lastName: 'Lopez',
      licenseNumber: 'MAT-1',
      email: 'ana@example.com',
      phone: '',
      specialtyIds: [specialty.id],
      userId: 'user-a',
      availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }]
    })
  });

  assert.equal(createResponse.status, 201);
  const professional = await createResponse.json();
  assert.equal(professional.specialtyIds[0], specialty.id);
});

test('rechaza disponibilidad fuera del horario institucional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      firstName: 'Bruno',
      lastName: 'Diaz',
      licenseNumber: 'MAT-2',
      email: 'bruno@example.com',
      phone: '',
      specialtyIds: [],
      userId: null,
      availability: [{ dayOfWeek: 1, startTime: '07:00', endTime: '09:00' }]
    })
  });

  assert.equal(response.status, 400);
});

test('el admin de otra institución no ve el profesional', async () => {
  const listResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
    headers: authHeaders('admin-a-token')
  });
  const page = await listResponse.json();
  const professionalId = page.items[0].id;

  const foreignResponse = await fetch(`${baseUrl}/api/v1/professionals/${professionalId}`, {
    headers: authHeaders('admin-b-token')
  });

  assert.equal(foreignResponse.status, 404);
});

test('la instalación asocia automáticamente la institución del deploy al autenticar', async () => {
  const meResponse = await fetch(`${baseUrl}/api/v1/users/me`, {
    headers: authHeaders('admin-new-token')
  });

  assert.equal(meResponse.status, 200);
  const profile = await meResponse.json();
  assert.equal(profile.institutionId, 'inst-a');

  const institutionResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    headers: authHeaders('admin-new-token')
  });
  assert.equal(institutionResponse.status, 200);
  assert.equal((await institutionResponse.json()).id, 'inst-a');
});

test('el cambio de horario institucional incompatible responde 409', async () => {
  const patchResponse = await fetch(`${baseUrl}/api/v1/institutions/me`, {
    method: 'PATCH',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '10:00' }]
    })
  });

  assert.equal(patchResponse.status, 409);
});