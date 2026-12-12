import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createApp } from '../src/app.js';
import { AppointmentStore } from '../src/appointment-store.js';
import { InstitutionStore } from '../src/institution-store.js';
import { PatientStore } from '../src/patient-store.js';
import { ProfessionalStore } from '../src/professional-store.js';
import { SpecialtyStore } from '../src/specialty-store.js';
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

const patient = {
  id: 'patient-1',
  institutionId: 'inst-a',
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

let baseUrl;
let server;

async function verifyIdToken(token) {
  if (token !== 'professional-a-token') {
    throw new Error('Token inválido');
  }
  return {
    uid: 'professional-a',
    email: 'professional-a@example.com',
    role: 'professional'
  };
}

before(async () => {
  const appointmentStore = new AppointmentStore();
  await appointmentStore.saveAtomic({
    appointment: {
      id: 'appt-clinical-1',
      institutionId: 'inst-a',
      patientId: 'patient-1',
      professionalId: 'pro-1',
      specialtyId: 'specialty-1',
      status: 'attended',
      startsAt: '2026-12-10T12:00:00.000Z',
      endsAt: '2026-12-10T12:30:00.000Z',
      updatedAt: '2026-12-10T12:30:00.000Z',
      date: '2026-12-10',
      dayOfWeek: 3,
      startMinutes: 720,
      endMinutes: 750,
      version: 1,
      reason: 'Consulta',
      notes: null,
      createdAt: '2026-12-10T12:00:00.000Z',
      createdBy: 'professional-a',
      updatedBy: 'professional-a'
    },
    event: {
      id: 'evt-clinical-1',
      action: 'appointment.attended',
      actorId: 'professional-a',
      fromStatus: 'confirmed',
      toStatus: 'attended',
      at: '2026-12-10T12:30:00.000Z'
    },
    onBeforeSave: async () => {}
  });

  const app = createApp(new PatientStore([patient]), {
    verifyIdToken,
    clinicalNow: () => new Date('2026-12-11T12:00:00.000Z'),
    userStore: new UserStore([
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
    professionalStore: new ProfessionalStore([professional]),
    specialtyStore: new SpecialtyStore([specialty]),
    appointmentStore,
    deploymentInstitutionId: '',
    healthsitesService: { getHealthsites: async () => [] }
  });

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
});

test('acepta notas clínicas largas dentro del límite de 64 KB', async () => {
  const content = 'x'.repeat(9000);
  const response = await fetch(`${baseUrl}/api/v1/patients/patient-1/clinical-records`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer professional-a-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ type: 'attention', content })
  });
  assert.equal(response.status, 201);
  const record = await response.json();
  assert.equal(record.content.length, 9000);
});

test('rechaza notas que superan el máximo de contenido', async () => {
  const response = await fetch(`${baseUrl}/api/v1/patients/patient-1/clinical-records`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer professional-a-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ type: 'attention', content: 'y'.repeat(10001) })
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.code, 'INVALID_CLINICAL_RECORD');
});

test('mantiene el límite global de 8 KB en otras rutas JSON', async () => {
  const response = await fetch(`${baseUrl}/api/v1/patients`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer professional-a-token',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ data: 'z'.repeat(9000) })
  });
  assert.equal(response.status, 413);
});