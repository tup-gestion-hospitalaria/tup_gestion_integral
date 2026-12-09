import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { cuilCheckDigitFromBody } from '../src/cuil-utils.js';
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
  },
  {
    uid: 'user-b',
    email: 'user-b@example.com',
    displayName: 'User B',
    photoUrl: null,
    role: 'user',
    status: 'approved',
    active: true,
    institutionId: 'inst-b',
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
  'user-a-token': { uid: 'user-a', email: 'user-a@example.com', role: 'user' },
  'user-b-token': { uid: 'user-b', email: 'user-b@example.com', role: 'user' }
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

let professionalIdentityCounter = 0;

function cuilForFemaleDni(dni) {
  const padded = String(dni).replace(/\D/g, '').padStart(8, '0').slice(-8);
  const base = `27${padded}`;
  return `${base}${cuilCheckDigitFromBody(base)}`;
}

function professionalPayload(overrides = {}) {
  professionalIdentityCounter += 1;
  const serial = professionalIdentityCounter;
  const documentNumber = String(30_123_456 + serial);
  return {
    firstName: 'Ana',
    lastName: 'Lopez',
    documentType: 'DNI',
    documentNumber,
    cuil: cuilForFemaleDni(documentNumber),
    birthDate: '15-03-1990',
    sex: 'F',
    licenseNumber: `MAT-${serial}`,
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: `prof-${serial}@example.com`,
    phone: '',
    landline: '',
    specialtyIds: [],
    userId: null,
    availability: [],
    ...overrides
  };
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
    body: JSON.stringify(
      professionalPayload({
        licenseNumber: 'MAT-1',
        email: 'ana@example.com'
      })
    )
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
    body: JSON.stringify(
      professionalPayload({
        licenseNumber: 'MAT-1',
        email: 'ana@example.com',
        specialtyIds: [specialty.id],
        userId: 'user-a',
        availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }]
      })
    )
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
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Bruno',
        lastName: 'Diaz',
        email: 'bruno@example.com',
        availability: [{ dayOfWeek: 1, startTime: '07:00', endTime: '09:00' }]
      })
    )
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

test('rechaza franjas solapadas del mismo profesional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Carla',
        lastName: 'Solape',
        licenseNumber: 'MAT-OVERLAP',
        email: 'carla@example.com',
        availability: [
          { dayOfWeek: 2, startTime: '09:00', endTime: '12:00' },
          { dayOfWeek: 2, startTime: '11:00', endTime: '13:00' }
        ]
      })
    )
  });

  assert.equal(response.status, 400);
});

test('permite franjas contiguas del mismo profesional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Diego',
        lastName: 'Contiguo',
        licenseNumber: 'MAT-TOUCH',
        email: 'diego@example.com',
        availability: [
          { dayOfWeek: 2, startTime: '09:00', endTime: '12:00' },
          { dayOfWeek: 2, startTime: '12:00', endTime: '15:00' }
        ]
      })
    )
  });

  assert.equal(response.status, 201);
});

test('rechaza matrícula duplicada en la misma institución', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Otro',
        lastName: 'Duplicado',
        licenseNumber: 'MAT-1',
        email: 'dup@example.com'
      })
    )
  });

  assert.equal(response.status, 409);
});

test('rechaza CUIL duplicado en la misma institución', async () => {
  const listResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
    headers: authHeaders('admin-a-token')
  });
  const page = await listResponse.json();
  const existing = page.items.find((item) => item.licenseNumber === 'MAT-1');
  assert.ok(existing);

  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Otro',
        lastName: 'Cuil',
        licenseNumber: 'MAT-DUP-CUIL',
        email: 'dupcuil@example.com',
        documentNumber: '39999999',
        cuil: existing.cuil
      })
    )
  });

  assert.equal(response.status, 409);
});

test('check-identity detecta documento existente', async () => {
  const listResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
    headers: authHeaders('admin-a-token')
  });
  const page = await listResponse.json();
  const existing = page.items.find((item) => item.licenseNumber === 'MAT-1');
  assert.ok(existing);

  const checkUrl = new URL(`${baseUrl}/api/v1/professionals/check-identity`);
  checkUrl.searchParams.set('documentType', existing.documentType);
  checkUrl.searchParams.set('documentNumber', existing.documentNumber);

  const response = await fetch(checkUrl, {
    headers: authHeaders('admin-a-token')
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.duplicate, true);
  assert.equal(body.match.id, existing.id);
  assert.equal(body.match.matchedBy, 'document');
});

test('rechaza especialidad de otra institución', async () => {
  const foreignSpecialty = await fetch(`${baseUrl}/api/v1/specialties`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-b-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ name: 'Oftalmología B' })
  });
  assert.equal(foreignSpecialty.status, 201);
  const { id: foreignId } = await foreignSpecialty.json();

  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Elena',
        lastName: 'Foránea',
        licenseNumber: 'MAT-FOREIGN-SPEC',
        email: 'elena@example.com',
        specialtyIds: [foreignId]
      })
    )
  });

  assert.equal(response.status, 400);
});

test('rechaza especialidad inactiva de la institución', async () => {
  const specialtyResponse = await fetch(`${baseUrl}/api/v1/specialties`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ name: 'Inactiva Test' })
  });
  assert.equal(specialtyResponse.status, 201);
  const specialty = await specialtyResponse.json();

  const deactivate = await fetch(`${baseUrl}/api/v1/specialties/${specialty.id}`, {
    method: 'DELETE',
    headers: authHeaders('admin-a-token')
  });
  assert.equal(deactivate.status, 200);

  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Fede',
        lastName: 'Inactiva',
        licenseNumber: 'MAT-INACTIVE-SPEC',
        email: 'fede@example.com',
        specialtyIds: [specialty.id]
      })
    )
  });

  assert.equal(response.status, 400);
});

test('rechaza vincular un usuario ya asociado a otro profesional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Duplicado',
        lastName: 'Usuario',
        licenseNumber: 'MAT-DUP-USER',
        email: 'dupuser@example.com',
        userId: 'user-a'
      })
    )
  });

  assert.equal(response.status, 409);
});

test('rechaza vincular usuario de otra institución', async () => {
  const response = await fetch(`${baseUrl}/api/v1/professionals`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      professionalPayload({
        firstName: 'Foráneo',
        lastName: 'Usuario',
        licenseNumber: 'MAT-FOREIGN-USER',
        email: 'foreignuser@example.com',
        userId: 'user-b'
      })
    )
  });

  assert.equal(response.status, 400);
});

test('el usuario sin rol admin no puede modificar profesionales', async () => {
  const listResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
    headers: authHeaders('admin-a-token')
  });
  const page = await listResponse.json();
  const professionalId = page.items[0].id;

  const patchResponse = await fetch(`${baseUrl}/api/v1/professionals/${professionalId}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders('user-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ phone: '123456' })
  });

  assert.equal(patchResponse.status, 403);
});

test('solo admin puede reemplazar disponibilidad horaria', async () => {
  const listResponse = await fetch(`${baseUrl}/api/v1/professionals`, {
    headers: authHeaders('admin-a-token')
  });
  const page = await listResponse.json();
  const professionalId = page.items[0].id;

  const forbidden = await fetch(`${baseUrl}/api/v1/professionals/${professionalId}/availability`, {
    method: 'PUT',
    headers: {
      ...authHeaders('user-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      availability: [{ dayOfWeek: 1, startTime: '10:00', endTime: '11:00' }]
    })
  });
  assert.equal(forbidden.status, 403);

  const allowed = await fetch(`${baseUrl}/api/v1/professionals/${professionalId}/availability`, {
    method: 'PUT',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      availability: [{ dayOfWeek: 1, startTime: '10:00', endTime: '11:00' }]
    })
  });
  assert.equal(allowed.status, 200);
});