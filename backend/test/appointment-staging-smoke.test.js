import assert from 'node:assert/strict';
import { test } from 'node:test';

import { validateStagingAppointments } from '../src/appointment-staging-smoke.js';

test('usa recursos sintéticos y respeta los contratos HTTP de GI-25', async () => {
  const fixture = stagingFixture();

  const result = await validateStagingAppointments({
    baseUrl: 'https://api.example.test',
    firebaseWebApiKey: 'public-key',
    email: 'private@example.test',
    password: 'private-password',
    runId: '48654652627',
    fetchImplementation: fixture.fetch
  });

  assert.equal(result.role, 'admin');
  assert.ok(result.checks.includes('appointment-create-and-query'));
  assert.ok(result.checks.includes('appointment-cancelled-and-slot-released'));
  assert.ok(result.checks.includes('synthetic-cleanup'));

  const patientCreate = fixture.calls.find(
    (call) => call.method === 'POST' && call.path === '/api/v1/patients'
  );
  assert.equal(patientCreate.body.lastName, 'GI25-STAGING-SMOKE');
  assert.match(patientCreate.body.email, /^gi25-smoke-patient-/);
  assert.equal(
    fixture.calls.some((call) => call.method === 'GET' && call.path.startsWith('/api/v1/patients?')),
    false
  );
  assert.ok(
    fixture.calls.some(
      (call) => call.method === 'DELETE' && call.path === '/api/v1/patients/patient-smoke?version=1'
    )
  );
  assert.ok(
    fixture.calls
      .filter((call) => call.path.startsWith('/api/v1/'))
      .every((call) => call.authorization === 'Bearer ephemeral-token')
  );
});

test('informa conjuntamente el fallo funcional y todos los fallos de limpieza', async () => {
  const fixture = stagingFixture({ failSpecialtyCheck: true, failCleanup: true });

  await assert.rejects(
    validateStagingAppointments({
      baseUrl: 'https://api.example.test',
      firebaseWebApiKey: 'public-key',
      email: 'private@example.test',
      password: 'private-password',
      runId: '48654652628',
      fetchImplementation: fixture.fetch
    }),
    (error) => {
      assert.match(error.message, /Falló la validación funcional/);
      assert.match(error.message, /SPECIALTY_NOT_FOUND/);
      assert.match(error.message, /appointment, professional, patient/);
      assert.doesNotMatch(error.message, /private@example\.test|private-password|ephemeral-token/);
      return true;
    }
  );
});

test('registra el turno antes de validarlo y limpia una respuesta creada pero inválida', async () => {
  const fixture = stagingFixture({ malformedInitialAppointment: true });

  await assert.rejects(runSmoke(fixture, '48654652629'), /contrato OpenAPI/);
  assert.ok(transitionCall(fixture, 'appointment-1'));
});

test('limpia también una creación inesperada durante una prueba de rechazo', async () => {
  const fixture = stagingFixture({ unexpectedOverlapCreation: true });

  await assert.rejects(runSmoke(fixture, '48654652630'), /PROFESSIONAL_BUSY/);
  assert.ok(transitionCall(fixture, 'appointment-1'));
  assert.ok(transitionCall(fixture, 'appointment-unexpected'));
});

test('conserva la versión actualizada para limpiar después de una reprogramación inválida', async () => {
  const fixture = stagingFixture({ malformedReschedule: true });

  await assert.rejects(runSmoke(fixture, '48654652631'), /contrato OpenAPI/);
  assert.equal(transitionCall(fixture, 'appointment-1').body.version, 2);
});

function runSmoke(fixture, runId) {
  return validateStagingAppointments({
    baseUrl: 'https://api.example.test',
    firebaseWebApiKey: 'public-key',
    email: 'private@example.test',
    password: 'private-password',
    runId,
    fetchImplementation: fixture.fetch
  });
}

function transitionCall(fixture, appointmentId) {
  return fixture.calls.find(
    (call) =>
      call.method === 'POST' &&
      call.path === `/api/v1/appointments/${appointmentId}/transitions`
  );
}

function stagingFixture({
  failSpecialtyCheck = false,
  failCleanup = false,
  malformedInitialAppointment = false,
  unexpectedOverlapCreation = false,
  malformedReschedule = false
} = {}) {
  const calls = [];
  let appointmentPosts = 0;
  let firstAppointment = null;
  let replacement = null;
  let unexpectedAppointment = null;

  const fetch = async (url, options = {}) => {
    if (url.startsWith('https://identitytoolkit.googleapis.com/')) {
      return jsonResponse(200, { idToken: 'ephemeral-token' });
    }

    const parsed = new URL(url);
    const method = options.method ?? 'GET';
    const path = `${parsed.pathname}${parsed.search}`;
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ method, path, body, authorization: options.headers?.Authorization });

    if (method === 'GET' && path === '/api/v1/users/me') {
      return jsonResponse(200, { role: 'admin', status: 'approved', active: true });
    }
    if (method === 'GET' && path === '/api/v1/institutions/me') {
      return jsonResponse(200, {
        id: 'institution-1',
        openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '12:00' }]
      });
    }
    if (method === 'GET' && path === '/api/v1/specialties?active=true') {
      return jsonResponse(200, [{ id: 'specialty-1', active: true }]);
    }
    if (method === 'POST' && path === '/api/v1/patients') {
      return jsonResponse(201, { id: 'patient-smoke', version: 1, ...body });
    }
    if (method === 'POST' && path === '/api/v1/professionals') {
      return jsonResponse(201, { id: 'professional-smoke', ...body });
    }
    if (method === 'POST' && path === '/api/v1/appointments') {
      appointmentPosts += 1;
      if (appointmentPosts === 1) {
        firstAppointment = appointment('appointment-1', body, 1);
        if (malformedInitialAppointment) firstAppointment.specialtyId = 'unexpected-specialty';
        return jsonResponse(201, firstAppointment);
      }
      if (appointmentPosts === 2) {
        if (unexpectedOverlapCreation) {
          unexpectedAppointment = appointment('appointment-unexpected', body, 1);
          return jsonResponse(201, unexpectedAppointment);
        }
        return jsonResponse(409, { code: 'PROFESSIONAL_BUSY' });
      }
      if (appointmentPosts === 3) {
        return failSpecialtyCheck
          ? jsonResponse(500, { code: 'INTERNAL_ERROR' })
          : jsonResponse(404, { code: 'SPECIALTY_NOT_FOUND' });
      }
      if (appointmentPosts === 4) {
        return jsonResponse(409, { code: 'OUTSIDE_AVAILABILITY' });
      }
      replacement = appointment('appointment-2', body, 1);
      return jsonResponse(201, replacement);
    }
    if (method === 'GET' && path === '/api/v1/appointments/appointment-1') {
      return jsonResponse(200, firstAppointment);
    }
    if (method === 'GET' && path.startsWith('/api/v1/appointments?')) {
      return jsonResponse(200, {
        items: [firstAppointment],
        page: 1,
        limit: 20,
        total: 1,
        totalPages: 1
      });
    }
    if (method === 'PATCH' && path === '/api/v1/appointments/appointment-1') {
      firstAppointment = { ...firstAppointment, ...body, version: 2 };
      if (malformedReschedule) firstAppointment.specialtyId = 'unexpected-specialty';
      return jsonResponse(200, firstAppointment);
    }
    if (method === 'PUT' && path === '/api/v1/professionals/professional-smoke/availability') {
      return jsonResponse(409, { code: 'APPOINTMENT_AVAILABILITY_CONFLICT' });
    }
    if (method === 'POST' && path.endsWith('/transitions')) {
      if (failCleanup) return jsonResponse(500, { code: 'CLEANUP_FAILED' });
      if (path.includes('appointment-1')) {
        firstAppointment = { ...firstAppointment, status: 'cancelled', version: 3 };
        return jsonResponse(200, firstAppointment);
      }
      if (path.includes('appointment-unexpected')) {
        unexpectedAppointment = { ...unexpectedAppointment, status: 'cancelled', version: 2 };
        return jsonResponse(200, unexpectedAppointment);
      }
      replacement = { ...replacement, status: 'cancelled', version: 2 };
      return jsonResponse(200, replacement);
    }
    if (method === 'DELETE' && path === '/api/v1/professionals/professional-smoke') {
      return failCleanup
        ? jsonResponse(500, { code: 'CLEANUP_FAILED' })
        : jsonResponse(200, { id: 'professional-smoke', active: false });
    }
    if (method === 'DELETE' && path === '/api/v1/patients/patient-smoke?version=1') {
      return failCleanup
        ? jsonResponse(500, { code: 'CLEANUP_FAILED' })
        : jsonResponse(204, null);
    }
    return jsonResponse(500, { code: 'UNEXPECTED_REQUEST', method, path });
  };

  return { calls, fetch };
}

function appointment(id, body, version) {
  return {
    id,
    institutionId: 'institution-1',
    ...body,
    date: body.startsAt.slice(0, 10),
    status: 'pending',
    version
  };
}

function jsonResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body
  };
}
