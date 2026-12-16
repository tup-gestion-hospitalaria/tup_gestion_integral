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

const specialty = {
  id: 'specialty-1',
  institutionId: 'inst-a',
  name: 'Clínica médica',
  active: true,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'admin-a',
  updatedBy: 'admin-a'
};

const unrelatedSpecialty = {
  ...specialty,
  id: 'specialty-2',
  name: 'Cardiología'
};

const inactiveSpecialty = {
  ...specialty,
  id: 'specialty-inactive',
  name: 'Especialidad inactiva',
  active: false
};

const professional = {
  id: 'pro-1',
  institutionId: 'inst-a',
  firstName: 'María',
  lastName: 'Gómez',
  licenseNumber: 'MAT-1',
  email: 'maria@example.com',
  phone: '',
  specialtyIds: ['specialty-1'],
  userId: 'professional-a',
  availability: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
  active: true,
  appointmentDurationMinutes: 30,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'admin-a',
  updatedBy: 'admin-a'
};

const inactiveProfessional = {
  ...professional,
  id: 'pro-inactive',
  licenseNumber: 'MAT-2',
  email: 'inactive@example.com',
  userId: null,
  active: false
};

const professionalTwo = {
  ...professional,
  id: 'pro-2',
  licenseNumber: 'MAT-3',
  email: 'second@example.com',
  userId: null
};

let baseUrl;
let server;
let appointmentStore;

const decodedTokens = {
  'admin-a-token': { uid: 'admin-a', email: 'admin-a@example.com', role: 'admin' },
  'user-a-token': { uid: 'user-a', email: 'user-a@example.com', role: 'administrative' },
  'professional-a-token': {
    uid: 'professional-a',
    email: 'professional-a@example.com',
    role: 'professional'
  },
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
    specialtyId: 'specialty-1',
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
        role: 'administrative',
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
      },
      {
        uid: 'professional-a',
        email: 'professional-a@example.com',
        displayName: 'Profesional A',
        role: 'professional',
        status: 'approved',
        active: true,
        institutionId: 'inst-a',
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z'
      }
    ]),
    institutionStore: new InstitutionStore([institution]),
    professionalStore: new ProfessionalStore([
      professional,
      professionalTwo,
      inactiveProfessional
    ]),
    specialtyStore: new SpecialtyStore([specialty, unrelatedSpecialty, inactiveSpecialty]),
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

test('consulta detalle y listado filtrado del turno creado', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        patientId: 'patient-2',
        startsAt: '2025-01-13T14:00:00.000Z',
        endsAt: '2025-01-13T14:30:00.000Z'
      })
    )
  });
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();

  const detailResponse = await fetch(`${baseUrl}/api/v1/appointments/${created.id}`, {
    headers: authHeaders('admin-a-token')
  });
  assert.equal(detailResponse.status, 200);
  const detail = await detailResponse.json();
  assert.equal(detail.id, created.id);
  assert.equal(detail.history.length, 1);

  const listResponse = await fetch(
    `${baseUrl}/api/v1/appointments?from=2025-01-13&to=2025-01-13&patientId=patient-2&status=pending`,
    { headers: authHeaders('admin-a-token') }
  );
  assert.equal(listResponse.status, 200);
  const page = await listResponse.json();
  assert.ok(page.items.some((item) => item.id === created.id));
});

test('el filtro por especialidad incluye turnos legados sin specialtyId del profesional', async () => {
  appointmentStore.appointments.set('legacy-without-specialty', {
    id: 'legacy-without-specialty',
    institutionId: 'inst-a',
    professionalId: 'pro-1',
    patientId: 'patient-1',
    startsAt: '2024-01-08T14:00:00.000Z',
    endsAt: '2024-01-08T14:30:00.000Z',
    date: '2024-01-08',
    dayOfWeek: 1,
    startMinutes: 660,
    endMinutes: 690,
    status: 'confirmed',
    reason: null,
    notes: null,
    version: 1,
    ...auditFields
  });

  const matching = await fetch(
    `${baseUrl}/api/v1/appointments?from=2024-01-08&to=2024-01-08&specialtyId=specialty-1`,
    { headers: authHeaders('admin-a-token') }
  );
  assert.equal(matching.status, 200);
  const matchingPage = await matching.json();
  assert.deepEqual(matchingPage.items.map((item) => item.id), ['legacy-without-specialty']);
  assert.equal(matchingPage.items[0].specialtyId, null);

  const unrelated = await fetch(
    `${baseUrl}/api/v1/appointments?from=2024-01-08&to=2024-01-08&specialtyId=specialty-2`,
    { headers: authHeaders('admin-a-token') }
  );
  assert.equal(unrelated.status, 200);
  assert.equal((await unrelated.json()).total, 0);
});

test('rechaza el campo de sobreturno fuera del MVP', async () => {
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

  assert.equal(response.status, 400);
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

test('rechaza turno solapado del mismo paciente con otro profesional', async () => {
  const first = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T12:00:00.000Z',
        endsAt: '2025-01-06T12:30:00.000Z'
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
        professionalId: 'pro-2',
        startsAt: '2025-01-06T12:00:00.000Z',
        endsAt: '2025-01-06T12:30:00.000Z'
      })
    )
  });

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'PATIENT_BUSY');
});

test('una cancelación libera el horario para otro turno', async () => {
  const first = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        startsAt: '2025-01-06T13:00:00.000Z',
        endsAt: '2025-01-06T13:30:00.000Z'
      })
    )
  });
  assert.equal(first.status, 201);
  const created = await first.json();

  const cancellation = await fetch(
    `${baseUrl}/api/v1/appointments/${created.id}/transitions`,
    {
      method: 'POST',
      headers: {
        ...authHeaders('admin-a-token'),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'cancelled', version: created.version })
    }
  );
  assert.equal(cancellation.status, 200);

  const replacement = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        patientId: 'patient-2',
        startsAt: '2025-01-06T13:00:00.000Z',
        endsAt: '2025-01-06T13:30:00.000Z'
      })
    )
  });

  assert.equal(replacement.status, 201);
});

test('rechaza turnos con profesionales inactivos', async () => {
  const response = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: {
      ...authHeaders('admin-a-token'),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(
      appointmentPayload({
        professionalId: 'pro-inactive',
        startsAt: '2025-01-06T10:00:00.000Z',
        endsAt: '2025-01-06T10:30:00.000Z'
      })
    )
  });

  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.code, 'PROFESSIONAL_INACTIVE');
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
        startsAt: '2025-01-06T11:00:00.000Z',
        endsAt: '2025-01-06T11:30:00.000Z'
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

test('completa los estados attended y absent y bloquea transiciones terminales', async () => {
  async function createAndConfirm(patientId, startsAt, endsAt) {
    const createResponse = await fetch(`${baseUrl}/api/v1/appointments`, {
      method: 'POST',
      headers: {
        ...authHeaders('admin-a-token'),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(appointmentPayload({ patientId, startsAt, endsAt }))
    });
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();

    const confirmResponse = await fetch(
      `${baseUrl}/api/v1/appointments/${created.id}/transitions`,
      {
        method: 'POST',
        headers: {
          ...authHeaders('admin-a-token'),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: 'confirmed', version: created.version })
      }
    );
    assert.equal(confirmResponse.status, 200);
    return confirmResponse.json();
  }

  const confirmedForAttendance = await createAndConfirm(
    'patient-1',
    '2025-01-13T14:30:00.000Z',
    '2025-01-13T15:00:00.000Z'
  );
  const attendedResponse = await fetch(
    `${baseUrl}/api/v1/appointments/${confirmedForAttendance.id}/transitions`,
    {
      method: 'POST',
      headers: {
        ...authHeaders('admin-a-token'),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        status: 'attended',
        version: confirmedForAttendance.version
      })
    }
  );
  assert.equal(attendedResponse.status, 200);
  const attended = await attendedResponse.json();
  assert.equal(attended.status, 'attended');

  const terminalResponse = await fetch(
    `${baseUrl}/api/v1/appointments/${attended.id}/transitions`,
    {
      method: 'POST',
      headers: {
        ...authHeaders('admin-a-token'),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'cancelled', version: attended.version })
    }
  );
  assert.equal(terminalResponse.status, 409);

  const confirmedForAbsence = await createAndConfirm(
    'patient-2',
    '2025-01-13T15:00:00.000Z',
    '2025-01-13T15:30:00.000Z'
  );
  const absentResponse = await fetch(
    `${baseUrl}/api/v1/appointments/${confirmedForAbsence.id}/transitions`,
    {
      method: 'POST',
      headers: {
        ...authHeaders('admin-a-token'),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'absent', version: confirmedForAbsence.version })
    }
  );
  assert.equal(absentResponse.status, 200);
  const absent = await absentResponse.json();
  assert.equal(absent.status, 'absent');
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

test('exige una especialidad activa y asociada al profesional', async () => {
  for (const specialtyId of ['specialty-2', 'specialty-inactive']) {
    const response = await fetch(`${baseUrl}/api/v1/appointments`, {
      method: 'POST',
      headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
      body: JSON.stringify(appointmentPayload({ specialtyId, startsAt: '2030-01-07T14:00:00.000Z', endsAt: '2030-01-07T14:30:00.000Z' }))
    });
    assert.equal(response.status, 409);
  }
});

test('aplica la matriz de permisos y limita al profesional a su propia agenda', async () => {
  const forbiddenCreate = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: { ...authHeaders('professional-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify(appointmentPayload({ startsAt: '2030-01-07T14:00:00.000Z', endsAt: '2030-01-07T14:30:00.000Z' }))
  });
  assert.equal(forbiddenCreate.status, 403);

  const ownCreate = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify(appointmentPayload({ startsAt: '2030-01-07T14:00:00.000Z', endsAt: '2030-01-07T14:30:00.000Z' }))
  });
  assert.equal(ownCreate.status, 201);
  const own = await ownCreate.json();
  const confirm = await fetch(`${baseUrl}/api/v1/appointments/${own.id}/transitions`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'confirmed', version: own.version })
  });
  assert.equal(confirm.status, 200);
  const confirmed = await confirm.json();

  const administrativeAttendance = await fetch(`${baseUrl}/api/v1/appointments/${own.id}/transitions`, {
    method: 'POST',
    headers: { ...authHeaders('user-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'attended', version: confirmed.version })
  });
  assert.equal(administrativeAttendance.status, 403);
  const professionalAttendance = await fetch(`${baseUrl}/api/v1/appointments/${own.id}/transitions`, {
    method: 'POST',
    headers: { ...authHeaders('professional-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'attended', version: confirmed.version })
  });
  assert.equal(professionalAttendance.status, 200);

  const otherCreate = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify(appointmentPayload({ professionalId: 'pro-2', patientId: 'patient-2', startsAt: '2030-01-07T15:00:00.000Z', endsAt: '2030-01-07T15:30:00.000Z' }))
  });
  assert.equal(otherCreate.status, 201);
  const ownAgenda = await fetch(`${baseUrl}/api/v1/appointments?from=2030-01-07&to=2030-01-07`, {
    headers: authHeaders('professional-a-token')
  });
  assert.equal(ownAgenda.status, 200);
  const page = await ownAgenda.json();
  assert.ok(page.items.length > 0);
  assert.ok(page.items.every((item) => item.professionalId === 'pro-1'));
});

test('rechaza sin cambios una reducción de disponibilidad que deja turnos futuros afuera', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/appointments`, {
    method: 'POST',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify(appointmentPayload({ patientId: 'patient-2', startsAt: '2030-01-07T16:00:00.000Z', endsAt: '2030-01-07T16:30:00.000Z' }))
  });
  assert.equal(createResponse.status, 201);

  const reduction = await fetch(`${baseUrl}/api/v1/professionals/pro-1/availability`, {
    method: 'PUT',
    headers: { ...authHeaders('admin-a-token'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ availability: [{ dayOfWeek: 1, startTime: '08:00', endTime: '12:00' }] })
  });
  assert.equal(reduction.status, 409);
  const error = await reduction.json();
  assert.equal(error.code, 'APPOINTMENT_AVAILABILITY_CONFLICT');

  const professionalResponse = await fetch(`${baseUrl}/api/v1/professionals/pro-1`, {
    headers: authHeaders('admin-a-token')
  });
  assert.equal(professionalResponse.status, 200);
  const current = await professionalResponse.json();
  assert.deepEqual(current.availability, professional.availability);
});
});
