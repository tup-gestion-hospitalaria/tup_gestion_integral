import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { createApp } from '../src/app.js';
import { AppointmentStore } from '../src/appointment-store.js';
import { PatientStore } from '../src/patient-store.js';
import { UserStore } from '../src/user-store.js';
import { InstitutionStore } from '../src/institution-store.js';
import { ProfessionalStore } from '../src/professional-store.js';
import { SpecialtyStore } from '../src/specialty-store.js';

const auditFields = {
  version: 1,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'system',
  updatedBy: 'system',
  deletedAt: null,
  deletedBy: null
};

const activePatient = {
  id: 'patient-1',
  fullName: 'Ana',
  lastName: 'Pérez',
  documentNumber: '30123456',
  birthDate: '01-01-1990',
  email: 'ana@example.com',
  phone: '',
  contactPreference: '',
  contactHours: '',
  city: 'La Plata',
  country: 'Argentina',
  privateCare: true,
  insuranceName: '',
  affiliateNumber: '',
  plan: '',
  picture: '',
  active: true,
  ...auditFields
};

const activePatientTwo = {
  ...activePatient,
  id: 'patient-2',
  fullName: 'Luis',
  lastName: 'Díaz',
  documentNumber: '30987654',
  email: 'luis@example.com'
};

const institution = {
  id: 'inst-a',
  name: 'Institución A',
  active: true,
  openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'admin-a',
  updatedBy: 'admin-a'
};

const professional = {
  id: 'pro-1',
  institutionId: 'inst-a',
  firstName: 'María',
  lastName: 'Gómez',
  licenseNumber: 'MAT-1',
  email: 'maria@example.com',
  phone: '',
  specialtyIds: [],
  userId: null,
  availability: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
  active: true,
  appointmentDurationMinutes: 30,
  acceptsOverbookings: true,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'admin-a',
  updatedBy: 'admin-a'
};

let baseUrl;
let server;
let appointmentStore;

const decodedTokens = {
  'admin-a-token': { uid: 'admin-a', email: 'admin-a@example.com', role: 'admin' },
  'user-a-token': { uid: 'user-a', email: 'user-a@example.com', role: 'user' },
  'admin-no-inst-token': { uid: 'admin-new', email: 'admin-new@example.com', role: 'admin' }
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

function appointmentPayload(overrides = {}) {
  return {
    professionalId: 'pro-1',
    patientId: 'patient-1',
    startsAt: '2025-01-06T14:00:00.000Z',
    endsAt: '2025-01-06T14:30:00.000Z',
    reason: 'Consulta',
    notes: null,
    ...overrides
  };
}

before(async () => {
  appointmentStore = new AppointmentStore();
  const app = createApp(new PatientStore([activePatient, activePatientTwo]), {
    verifyIdToken,
    userStore: new UserStore([
      {
        uid: 'admin-a',
        email: 'admin-a@example.com',
        displayName: 'Admin A',
        role: 'admin',
        status: 'approved',
        active: true,
        institutionId: 'inst-a',
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z'
      },
      {
        uid: 'user-a',
        email: 'user-a@example.com',
        displayName: 'User A',
        role: 'user',
        status: 'approved',
        active: true,
        institutionId: 'inst-a',
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z'
      },
      {
        uid: 'admin-new',
        email: 'admin-new@example.com',
        displayName: 'Admin sin institución',
        role: 'admin',
        status: 'approved',
        active: true,
        institutionId: null,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z'
      }
    ]),
    institutionStore: new InstitutionStore([institution]),
    professionalStore: new ProfessionalStore([professional]),
    specialtyStore: new SpecialtyStore(),
    appointmentStore,
    deploymentInstitutionId: '',
    healthsitesService: { getHealthsites: async () => [] }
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

describe('appointments API', { concurrency: false }, () => {
test('sin institución no puede listar turnos', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments?from=2025-01-06&to=2025-01-06`, {
    headers: authHeaders('admin-no-inst-token')
  });

  assert.equal(response.status, 403);
  const body = await response.json();
  assert.equal(body.code, 'NO_INSTITUTION');
});

test('crea turno pendiente dentro de la disponibilidad', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('user-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(appointmentPayload())
  });

  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.status, 'pending');
  assert.equal(body.professionalId, 'pro-1');
});

test('permite sobreturno solapado cuando el profesional lo acepta', async () => {
  const first = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T16:00:00.000Z',
        endsAt: '2025-01-06T16:30:00.000Z'
      })
    )
  });
  assert.equal(first.status, 201);

  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        patientId: 'patient-2',
        startsAt: '2025-01-06T16:00:00.000Z',
        endsAt: '2025-01-06T16:30:00.000Z',
        overbooking: true
      })
    )
  });

  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.overbooking, true);
});

test('rechaza turno solapado del mismo profesional', async () => {
  const first = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T15:00:00.000Z',
        endsAt: '2025-01-06T15:30:00.000Z'
      })
    )
  });
  assert.equal(first.status, 201);

  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        patientId: 'patient-1',
        startsAt: '2025-01-06T15:00:00.000Z',
        endsAt: '2025-01-06T15:30:00.000Z'
      })
    )
  });

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'PROFESSIONAL_BUSY');
});

test('permite extremos contiguos para el mismo profesional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T14:30:00.000Z',
        endsAt: '2025-01-06T15:00:00.000Z'
      })
    )
  });

  assert.equal(response.status, 201);
});

test('rechaza duración distinta a la del profesional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T18:00:00.000Z',
        endsAt: '2025-01-06T18:15:00.000Z'
      })
    )
  });

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'APPOINTMENT_DURATION_MISMATCH');
});

test('rechaza horario fuera de la grilla del profesional', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T14:15:00.000Z',
        endsAt: '2025-01-06T14:45:00.000Z'
      })
    )
  });

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'APPOINTMENT_SLOT_NOT_ALIGNED');
});

test('rechaza horario fuera de disponibilidad', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T23:00:00.000Z',
        endsAt: '2025-01-06T23:30:00.000Z'
      })
    )
  });

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'OUTSIDE_AVAILABILITY');
});

test('aplica transiciones y versionado', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('user-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T16:00:00.000Z',
        endsAt: '2025-01-06T16:30:00.000Z'
      })
    )
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();

  const transition = await fetch(`${baseUrl}/api/v1/appointments/${created.id}/transitions`, {
    method: 'POST',
    headers: {
      ...authHeaders('user-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ status: 'confirmed', version: created.version })
  });

  assert.equal(transition.status, 200);
  const confirmed = await transition.json();
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.version, created.version + 1);
});

test('reprogramar valida superposición y version', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T17:00:00.000Z',
        endsAt: '2025-01-06T17:30:00.000Z'
      })
    )
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();

  const patch = await fetch(`${baseUrl}/api/v1/appointments/${created.id}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      version: created.version,
      startsAt: '2025-01-06T17:30:00.000Z',
      endsAt: '2025-01-06T18:00:00.000Z'
    })
  });

  assert.equal(patch.status, 200);
  const updated = await patch.json();
  assert.equal(updated.startsAt, '2025-01-06T17:30:00.000Z');
});
});