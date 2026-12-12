import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { CenterStore } from '../src/center-store.js';
import { PatientStore } from '../src/patient-store.js';
import { ProfessionalStore } from '../src/professional-store.js';
import { ReferralStore } from '../src/referral-store.js';
import { UserStore } from '../src/user-store.js';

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
  fullName: 'Ana Pérez',
  email: 'ana@example.com',
  city: 'La Plata',
  country: 'Argentina',
  picture: 'https://example.com/ana.jpg',
  active: true,
  ...auditFields
};

const inactivePatient = {
  id: 'patient-inactive',
  fullName: 'Inactivo',
  email: 'inactive@example.com',
  city: 'La Plata',
  country: 'Argentina',
  picture: 'https://example.com/inactive.jpg',
  active: false,
  ...auditFields
};

let baseUrl;
let server;
let referralStore;

const decodedTokens = {
  'user-token': {
    uid: 'user-1',
    email: 'user@example.com',
    name: 'Usuario de prueba',
    role: 'user'
  },
  'other-user-token': {
    uid: 'user-2',
    email: 'other@example.com',
    name: 'Otro usuario',
    role: 'user'
  },
  'admin-token': {
    uid: 'admin-1',
    email: 'admin@example.com',
    name: 'Administrador de prueba',
    role: 'admin'
  },
  'pending-token': {
    uid: 'user-pending',
    email: 'pending@example.com',
    name: 'Pendiente',
    role: null
  }
};

async function verifyIdToken(token) {
  const decodedToken = decodedTokens[token];
  if (!decodedToken) {
    throw new Error('Token inválido');
  }
  return decodedToken;
}

function authHeaders(role = 'user') {
  return { Authorization: `Bearer ${role}-token` };
}

function referralPayload(overrides = {}) {
  return {
    patientId: 'patient-1',
    destination: {
      healthsiteId: 'hs-1',
      name: 'Hospital Central',
      address: 'Calle 1 100'
    },
    reason: 'Evaluación especializada',
    notes: null,
    ...overrides
  };
}

before(async () => {
  referralStore = new ReferralStore();
  const userStore = new UserStore([
    {
      uid: 'user-1',
      email: 'user@example.com',
      displayName: 'Usuario de prueba',
      role: 'user',
      status: 'approved',
      active: true,
      institutionId: 'inst-a',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z'
    },
    {
      uid: 'user-2',
      email: 'other@example.com',
      displayName: 'Otro usuario',
      role: 'user',
      status: 'approved',
      active: true,
      institutionId: 'inst-a',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z'
    },
    {
      uid: 'admin-1',
      email: 'admin@example.com',
      displayName: 'Administrador de prueba',
      role: 'admin',
      status: 'approved',
      active: true,
      institutionId: 'inst-a',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z'
    }
  ]);

  const app = createApp(new PatientStore([activePatient, inactivePatient]), {
    verifyIdToken,
    userStore,
    referralStore,
    centerStore: new CenterStore([
      {
        id: 'center-1',
        institutionId: 'inst-a',
        name: 'Centro Interno',
        address: 'Interno 1',
        city: 'La Plata',
        phone: '',
        email: '',
        services: ['Clínica'],
        active: true,
        ...auditFields
      }
    ]),
    professionalStore: new ProfessionalStore([
      {
        id: 'professional-1',
        institutionId: 'inst-a',
        firstName: 'Ana',
        lastName: 'Profesional',
        documentType: 'DNI',
        documentNumber: '30111222',
        cuil: '20-30111222-1',
        birthDate: '01-01-1990',
        sex: 'F',
        licenseNumber: 'MP-1',
        licenseJurisdiction: 'Buenos Aires',
        profession: 'medico',
        email: 'profesional@example.com',
        phone: '',
        landline: '',
        specialtyIds: [],
        userId: 'user-1',
        availability: [],
        active: true,
        ...auditFields
      }
    ]),
    corsAllowedOrigins: ['http://localhost:4200']
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
});

test('POST crea borrador con snapshot, prioridad y evento inicial', async () => {
  const response = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(referralPayload())
  });
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.status, 'draft');
  assert.equal(body.priority, 'normal');
  assert.equal(body.responsibleId, 'user-1');
  assert.equal(body.requestingProfessionalId, null);
  assert.deepEqual(body.destination, {
    healthsiteId: 'hs-1',
    name: 'Hospital Central',
    address: 'Calle 1 100'
  });
  assert.equal(body.reason, 'Evaluación especializada');
  assert.equal(body.notes, null);
  assert.equal(body.createdBy, 'user-1');
  assert.equal(body.updatedBy, 'user-1');
  assert.ok(Number.isFinite(Date.parse(body.createdAt)));
  assert.equal(body.updatedAt, body.createdAt);
  assert.equal(body.submittedAt, null);
  assert.equal(body.decidedAt, null);
  assert.equal(body.closedAt, null);

  const events = await referralStore.listEvents(body.id);
  assert.equal(events.length, 1);
  assert.equal(events[0].action, 'referral.created');
  assert.equal(events[0].changes.requestingProfessionalId, null);

  const storedReferral = await referralStore.findById(body.id);
  assert.equal(storedReferral.requestingProfessionalId, null);
});

test('OPTIONS permite el encabezado Idempotency-Key', async () => {
  const response = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:4200',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type,idempotency-key'
    }
  });

  assert.equal(response.status, 204);
  const allowedHeaders = response.headers
    .get('access-control-allow-headers')
    .toLowerCase()
    .split(',')
    .map((header) => header.trim());
  assert.ok(allowedHeaders.includes('idempotency-key'));
});

test('GET por id incluye historial y listado por paciente', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-list',
          name: 'Centro Listado',
          address: 'Av. 2 200'
        }
      })
    )
  });

  test('filtra derivaciones por prioridad y rango de fechas', async () => {
    const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
      body: JSON.stringify(
        referralPayload({
          destination: {
            healthsiteId: 'hs-filter',
            name: 'Centro Filtro',
            address: 'Filtro 1'
          },
          priority: 'urgent'
        })
      )
    });
    const created = await createResponse.json();

    const listResponse = await fetch(
      `${baseUrl}/api/v1/referrals?priority=urgent&fromDate=2020-01-01&toDate=2030-01-01`,
      { headers: authHeaders('user') }
    );
    assert.equal(listResponse.status, 200);
    assert.ok((await listResponse.json()).some((item) => item.id === created.id));

    const invalidRange = await fetch(
      `${baseUrl}/api/v1/referrals?fromDate=2030-01-01&toDate=2020-01-01`,
      { headers: authHeaders('user') }
    );
    assert.equal(invalidRange.status, 400);
  });

  test('vincula profesional solicitante y valida destinos internos', async () => {
    const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
      body: JSON.stringify(
        referralPayload({
          destination: {
            healthsiteId: 'center-1',
            centerId: 'center-1',
            source: 'internal',
            name: 'Centro Interno',
            address: 'Interno 1'
          },
          requestingProfessionalId: 'professional-1'
        })
      )
    });
    assert.equal(createResponse.status, 201);
    const created = await createResponse.json();
    assert.equal(created.requestingProfessionalId, 'professional-1');
    assert.equal(created.destination.source, 'internal');

    const missingCenter = await fetch(`${baseUrl}/api/v1/referrals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
      body: JSON.stringify(
        referralPayload({
          destination: {
            healthsiteId: 'missing-center',
            centerId: 'missing-center',
            source: 'internal',
            name: 'Centro inexistente',
            address: 'Inexistente 1'
          }
        })
      )
    });
    assert.equal(missingCenter.status, 404);
  });
  const created = await createResponse.json();

  const byId = await fetch(`${baseUrl}/api/v1/referrals/${created.id}`, {
    headers: authHeaders('user')
  });
  assert.equal(byId.status, 200);
  const detail = await byId.json();
  assert.ok(Array.isArray(detail.history));
  assert.equal(detail.history.length, 1);

  const list = await fetch(`${baseUrl}/api/v1/referrals?patientId=patient-1`, {
    headers: authHeaders('user')
  });
  const items = await list.json();
  assert.ok(items.some((item) => item.id === created.id));
  assert.equal(items[0].history, undefined);
});

test('usuario ajeno recibe 403 al consultar derivación ajena', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-forbidden',
          name: 'Centro Privado',
          address: 'Secreto 1'
        }
      })
    )
  });
  const created = await createResponse.json();

  const forbidden = await fetch(`${baseUrl}/api/v1/referrals/${created.id}`, {
    headers: authHeaders('other-user')
  });
  assert.equal(forbidden.status, 403);

  const adminView = await fetch(`${baseUrl}/api/v1/referrals/${created.id}`, {
    headers: authHeaders('admin')
  });
  assert.equal(adminView.status, 200);
});

test('valida paciente inexistente e inactivo', async () => {
  const missing = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(referralPayload({ patientId: 'missing' }))
  });
  assert.equal(missing.status, 404);

  const inactive = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(referralPayload({ patientId: 'patient-inactive' }))
  });
  assert.equal(inactive.status, 409);
});

test('rechaza duplicados abiertos e idempotencia', async () => {
  const payload = referralPayload({
    destination: {
      healthsiteId: 'hs-dup',
      name: 'Centro Duplicado',
      address: 'Dup 1'
    }
  });

  const first = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': 'create-once',
      ...authHeaders('user')
    },
    body: JSON.stringify(payload)
  });
  assert.equal(first.status, 201);
  const created = await first.json();

  const replay = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': 'create-once',
      ...authHeaders('user')
    },
    body: JSON.stringify(payload)
  });
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).id, created.id);

  const duplicate = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(payload)
  });
  assert.equal(duplicate.status, 409);
});

test('dos altas concurrentes con la misma clave son una sola operación', async () => {
  const payload = referralPayload({
    destination: {
      healthsiteId: 'hs-concurrent-idempotency',
      name: 'Centro Concurrente',
      address: 'Concurrente 1'
    }
  });
  const request = () =>
    fetch(`${baseUrl}/api/v1/referrals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'create-concurrently-once',
        ...authHeaders('user')
      },
      body: JSON.stringify(payload)
    });

  const responses = await Promise.all([request(), request()]);
  const bodies = await Promise.all(responses.map((response) => response.json()));

  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [200, 201]
  );
  assert.equal(bodies[0].id, bodies[1].id);
  const stored = (await referralStore.listAll()).filter(
    (referral) =>
      referral.destination.healthsiteId === 'hs-concurrent-idempotency'
  );
  assert.equal(stored.length, 1);
});

test('bloquea saltos inválidos en el grafo y estados terminales', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-graph',
          name: 'Centro Grafo',
          address: 'Grafo 1'
        }
      })
    )
  });
  const created = await createResponse.json();

  const skipToAccepted = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('admin') },
      body: JSON.stringify({ to: 'accepted' })
    }
  );
  assert.equal(skipToAccepted.status, 409);

  await fetch(`${baseUrl}/api/v1/referrals/${created.id}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify({ to: 'submitted' })
  });
  await fetch(`${baseUrl}/api/v1/referrals/${created.id}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('admin') },
    body: JSON.stringify({ to: 'rejected', rejectionReason: 'No corresponde' })
  });

  const fromTerminal = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('admin') },
      body: JSON.stringify({ to: 'submitted' })
    }
  );
  assert.equal(fromTerminal.status, 409);
});

test('un usuario ajeno no puede enviar el borrador de otro', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-owner-only',
          name: 'Centro Dueño',
          address: 'Dueño 1'
        }
      })
    )
  });
  const created = await createResponse.json();

  const foreignSubmit = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('other-user') },
      body: JSON.stringify({ to: 'submitted' })
    }
  );
  assert.equal(foreignSubmit.status, 403);
});

test('transiciones inválidas y permisos de rol', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-transition',
          name: 'Centro Transición',
          address: 'Trans 1'
        }
      })
    )
  });
  const created = await createResponse.json();

  const submitResponse = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
      body: JSON.stringify({ to: 'submitted' })
    }
  );
  assert.equal(submitResponse.status, 200);

  const userAccept = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
      body: JSON.stringify({ to: 'accepted' })
    }
  );
  assert.equal(userAccept.status, 403);

  const invalid = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('admin') },
      body: JSON.stringify({ to: 'completed' })
    }
  );
  assert.equal(invalid.status, 409);

  const rejectMissingReason = await fetch(
    `${baseUrl}/api/v1/referrals/${created.id}/transitions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders('admin') },
      body: JSON.stringify({ to: 'rejected' })
    }
  );
  assert.equal(rejectMissingReason.status, 400);
});

test('el historial conserva eventos previos tras una transición', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-history',
          name: 'Centro Historial',
          address: 'Hist 1'
        }
      })
    )
  });
  const created = await createResponse.json();
  const firstEvents = await referralStore.listEvents(created.id);
  const firstSnapshot = structuredClone(firstEvents[0]);

  await fetch(`${baseUrl}/api/v1/referrals/${created.id}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify({ to: 'submitted' })
  });

  const events = await referralStore.listEvents(created.id);
  assert.equal(events.length, 2);
  assert.deepEqual(events[0], firstSnapshot);
  assert.equal(events[1].action, 'referral.submitted');
});

test('DELETE solo borrador y bloquea enviados', async () => {
  const draftResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-delete-draft',
          name: 'Centro Borrador',
          address: 'Del 1'
        }
      })
    )
  });
  const draft = await draftResponse.json();

  const deleteDraft = await fetch(`${baseUrl}/api/v1/referrals/${draft.id}`, {
    method: 'DELETE',
    headers: authHeaders('user')
  });
  assert.equal(deleteDraft.status, 204);
  assert.equal(await referralStore.findById(draft.id), null);

  const submittedCreate = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-delete-submitted',
          name: 'Centro Enviado',
          address: 'Del 2'
        }
      })
    )
  });
  const submittedReferral = await submittedCreate.json();
  await fetch(`${baseUrl}/api/v1/referrals/${submittedReferral.id}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify({ to: 'submitted' })
  });

  const deleteSubmitted = await fetch(
    `${baseUrl}/api/v1/referrals/${submittedReferral.id}`,
    {
      method: 'DELETE',
      headers: authHeaders('user')
    }
  );
  assert.equal(deleteSubmitted.status, 409);
});

test('PATCH persiste cambios en borrador y agrega evento updated', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-patch',
          name: 'Centro Patch',
          address: 'Patch 1'
        },
        notes: 'inicial'
      })
    )
  });
  const created = await createResponse.json();

  const patchResponse = await fetch(`${baseUrl}/api/v1/referrals/${created.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify({
      reason: 'Motivo revisado',
      priority: 'urgent',
      notes: 'actualizado'
    })
  });
  assert.equal(patchResponse.status, 200);
  const patched = await patchResponse.json();
  assert.equal(patched.reason, 'Motivo revisado');
  assert.equal(patched.priority, 'urgent');

  const stored = await referralStore.findById(created.id);
  assert.equal(stored.notes, 'actualizado');

  const events = await referralStore.listEvents(created.id);
  assert.equal(events.length, 2);
  assert.equal(events[1].action, 'referral.updated');
});

test('PATCH rechaza edición fuera de borrador', async () => {
  const createResponse = await fetch(`${baseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify(
      referralPayload({
        destination: {
          healthsiteId: 'hs-patch-block',
          name: 'Centro Bloqueado',
          address: 'Block 1'
        }
      })
    )
  });
  const created = await createResponse.json();
  await fetch(`${baseUrl}/api/v1/referrals/${created.id}/transitions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify({ to: 'submitted' })
  });

  const patchResponse = await fetch(`${baseUrl}/api/v1/referrals/${created.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders('user') },
    body: JSON.stringify({ notes: 'tarde' })
  });
  assert.equal(patchResponse.status, 409);
});

test('cuenta pendiente no puede crear derivaciones', async () => {
  const app = createApp(new PatientStore([activePatient]), {
    verifyIdToken,
    userStore: new UserStore([
      {
        uid: 'user-pending',
        email: 'pending@example.com',
        displayName: 'Pendiente',
        role: null,
        status: 'pending',
        active: false,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z'
      }
    ]),
    referralStore: new ReferralStore()
  });
  const pendingServer = app.listen(0);
  await new Promise((resolve) => pendingServer.once('listening', resolve));
  const pendingBaseUrl = `http://127.0.0.1:${pendingServer.address().port}`;

  const response = await fetch(`${pendingBaseUrl}/api/v1/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders('pending') },
    body: JSON.stringify(referralPayload())
  });
  assert.equal(response.status, 403);
  pendingServer.close();
});
