import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';

import {
  assertFails,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';

import { auth, bucket, db } from '../../src/firebase.js';
import { cuilCheckDigitFromBody } from '../../src/cuil-utils.js';
import { startServer } from '../../src/start-server.js';
import {
  EMULATOR_PROJECT_ID,
  emulatorInstitutions,
  emulatorPatients,
  emulatorProfessionals,
  emulatorSpecialties
} from '../fixtures/emulator-data.js';
import { resetAndSeedEmulators } from '../support/emulators.js';
import {
  fetchReferralDoc,
  referralBody,
  signIn
} from '../support/referral-emulator-helpers.js';

let baseUrl;
let server;
let rulesEnvironment;
let pendingUid;
const tokens = {};
const originalInstitutionId = process.env.INSTITUTION_ID;

async function request(path, { token, method = 'GET', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

before(async () => {
  process.env.INSTITUTION_ID = emulatorInstitutions[0].id;
  await resetAndSeedEmulators();

  tokens.user = await signIn('user@example.test', 'User1234!');
  tokens.admin = await signIn('admin@example.test', 'Admin1234!');
  tokens.administrative = await signIn(
    'administrative@example.test',
    'Administrative1234!'
  );
  tokens.professional = await signIn(
    'professional@example.test',
    'Professional1234!'
  );

  const pendingUser = await auth.createUser({
    uid: 'pending-emulator-user',
    email: 'pending@example.test',
    password: 'Pending1234!',
    displayName: 'Usuario pendiente'
  });
  pendingUid = pendingUser.uid;

  const peer = await auth.createUser({
    uid: 'peer-emulator-user',
    email: 'peer@example.test',
    password: 'Peer1234!',
    displayName: 'Usuario par'
  });
  await auth.setCustomUserClaims(peer.uid, { role: 'user' });

  const noRole = await auth.createUser({
    uid: 'no-role-emulator-user',
    email: 'norole@example.test',
    password: 'NoRole1234!',
    displayName: 'Cuenta sin rol'
  });
  await db.collection('users').doc(noRole.uid).set({
    uid: noRole.uid,
    email: noRole.email,
    displayName: noRole.displayName,
    role: null,
    status: 'approved',
    active: true
  });

  tokens.pending = await signIn('pending@example.test', 'Pending1234!');
  tokens.peer = await signIn('peer@example.test', 'Peer1234!');
  tokens.noRole = await signIn('norole@example.test', 'NoRole1234!');

  const started = await startServer({ host: '127.0.0.1', port: 0 });
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;

  const rules = await readFile(
    new URL('../../../firestore.rules', import.meta.url),
    'utf8'
  );
  const storageRules = await readFile(new URL('../../../storage.rules', import.meta.url), 'utf8');
  rulesEnvironment = await initializeTestEnvironment({
    projectId: EMULATOR_PROJECT_ID,
    firestore: { rules },
    storage: { rules: storageRules }
  });
});

after(async () => {
  await rulesEnvironment?.cleanup();

  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  if (originalInstitutionId === undefined) {
    delete process.env.INSTITUTION_ID;
  } else {
    process.env.INSTITUTION_ID = originalInstitutionId;
  }
});

test('una cuenta pending solo puede consultar su perfil hasta ser aprobada', async () => {
  const profileResponse = await request('/api/v1/users/me', {
    token: tokens.pending
  });
  assert.equal(profileResponse.status, 200);
  const profile = await profileResponse.json();
  assert.equal(profile.uid, pendingUid);
  assert.equal(profile.status, 'pending');
  assert.equal(profile.active, false);
  assert.equal(profile.role, null);

  for (const path of ['/api/v1/patients', '/api/v1/referrals']) {
    const response = await request(path, { token: tokens.pending });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, 'ACCOUNT_PENDING');
  }

  const approvalResponse = await request(
    `/api/v1/users/${pendingUid}/status`,
    {
      token: tokens.admin,
      method: 'PATCH',
      body: { status: 'approved', role: 'professional' }
    }
  );
  assert.equal(approvalResponse.status, 200);
  const approved = await approvalResponse.json();
  assert.equal(approved.status, 'approved');
  assert.equal(approved.active, true);
  assert.equal(approved.role, 'professional');

  const authUser = await auth.getUser(pendingUid);
  const storedUser = await db.collection('users').doc(pendingUid).get();
  assert.equal(authUser.customClaims.role, 'professional');
  assert.equal(storedUser.data().role, authUser.customClaims.role);

  tokens.approvedPending = await signIn(
    'pending@example.test',
    'Pending1234!'
  );
  const accessResponse = await request('/api/v1/patients', {
    token: tokens.approvedPending
  });
  assert.equal(accessResponse.status, 200);
});

test('turnos aplica permisos y aislamiento de agenda profesional en emuladores', async () => {
  const ownProfessional = emulatorProfessionals.find((item) => item.userId === 'professional-1');
  const otherProfessional = emulatorProfessionals.find((item) => item.userId === null);
  assert.ok(ownProfessional);
  assert.ok(otherProfessional);

  const forbiddenCreate = await request('/api/v1/appointments', {
    token: tokens.professional,
    method: 'POST',
    body: {
      professionalId: ownProfessional.id,
      specialtyId: ownProfessional.specialtyIds[0],
      patientId: emulatorPatients[0].id,
      startsAt: '2030-01-07T11:00:00.000Z',
      endsAt: '2030-01-07T11:30:00.000Z'
    }
  });
  assert.equal(forbiddenCreate.status, 403);

  const ownAgenda = await request(
    `/api/v1/appointments?professionalId=${ownProfessional.id}`,
    { token: tokens.professional }
  );
  assert.equal(ownAgenda.status, 200);
  const ownPage = await ownAgenda.json();
  assert.ok(ownPage.items.every((item) => item.professionalId === ownProfessional.id));

  const otherAgenda = await request(
    `/api/v1/appointments?professionalId=${otherProfessional.id}`,
    { token: tokens.professional }
  );
  assert.equal(otherAgenda.status, 200);
  assert.equal((await otherAgenda.json()).total, 0);

  const administrativeAgenda = await request(
    `/api/v1/appointments?professionalId=${otherProfessional.id}`,
    { token: tokens.administrative }
  );
  assert.equal(administrativeAgenda.status, 200);
  assert.ok((await administrativeAgenda.json()).total > 0);

  assert.ok(emulatorSpecialties.some((item) => item.id === ownProfessional.specialtyIds[0]));
});

test('los usuarios no pueden administrar roles ni modificar pacientes', async () => {
  for (const path of ['/api/v1/users', `/api/v1/users/${pendingUid}`]) {
    const response = await request(path, { token: tokens.user });
    assert.equal(response.status, 403);
  }

  const roleResponse = await request(
    `/api/v1/users/${pendingUid}/role`,
    {
      token: tokens.user,
      method: 'PATCH',
      body: { role: 'admin' }
    }
  );
  assert.equal(roleResponse.status, 403);

  const { id: _patientId, ...patient } = emulatorPatients[0];
  const operations = [
    request('/api/v1/patients', {
      token: tokens.user,
      method: 'POST',
      body: patient
    }),
    request('/api/v1/patients/patient-1', {
      token: tokens.user,
      method: 'PATCH',
      body: { active: false, version: 1 }
    }),
    request('/api/v1/patients/patient-1', {
      token: tokens.user,
      method: 'DELETE'
    })
  ];

  for (const response of await Promise.all(operations)) {
    assert.equal(response.status, 403);
  }

  const adminUsersResponse = await request('/api/v1/users', {
    token: tokens.admin
  });
  assert.equal(adminUsersResponse.status, 200);
});

test('cada rol estatutario aplica sus permisos sobre usuarios y pacientes', async () => {
  await Promise.all([
    request('/api/v1/users/me', { token: tokens.administrative }),
    request('/api/v1/users/me', { token: tokens.professional })
  ]);

  const administrativeUsers = await request('/api/v1/users', {
    token: tokens.administrative
  });
  assert.equal(administrativeUsers.status, 403);

  const professionalUsers = await request('/api/v1/users', {
    token: tokens.professional
  });
  assert.equal(professionalUsers.status, 403);

  const { id: _patientId, ...patient } = emulatorPatients[1];
  const administrativeCreate = await request('/api/v1/patients', {
    token: tokens.administrative,
    method: 'POST',
    body: { ...patient, documentNumber: '39999111', email: 'role-admin@example.test' }
  });
  assert.equal(administrativeCreate.status, 201);

  const professionalRead = await request('/api/v1/patients', {
    token: tokens.professional
  });
  assert.equal(professionalRead.status, 200);

  const professionalCreate = await request('/api/v1/patients', {
    token: tokens.professional,
    method: 'POST',
    body: { ...patient, documentNumber: '39999222', email: 'role-prof@example.test' }
  });
  assert.equal(professionalCreate.status, 403);

  const legacyRead = await request('/api/v1/patients', { token: tokens.user });
  assert.equal(legacyRead.status, 200);
  const legacyWrite = await request('/api/v1/patients', {
    token: tokens.user,
    method: 'POST',
    body: { ...patient, documentNumber: '39999333', email: 'role-legacy@example.test' }
  });
  assert.equal(legacyWrite.status, 403);
});

test('una cuenta aprobada sin rol no obtiene acceso operativo', async () => {
  const response = await request('/api/v1/patients', { token: tokens.noRole });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'NO_ROLE');
});

test('persiste la configuración institucional y aplica permisos en el emulador', async () => {
  assert.equal((await request('/api/v1/institutions/me')).status, 401);

  const forbidden = await request('/api/v1/institutions/me', {
    token: tokens.administrative,
    method: 'PATCH',
    body: { address: 'Calle no autorizada 123' }
  });
  assert.equal(forbidden.status, 403);

  const patchResponse = await request('/api/v1/institutions/me', {
    token: tokens.admin,
    method: 'PATCH',
    body: {
      address: 'Diagonal 74 1234, La Plata',
      phone: '+54 221 555-0303',
      email: 'staging@hospital.example',
      openingHours: [
        { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
        { dayOfWeek: 2, startTime: '08:00', endTime: '18:00' },
        { dayOfWeek: 3, startTime: '08:00', endTime: '18:00' },
        { dayOfWeek: 4, startTime: '08:00', endTime: '18:00' },
        { dayOfWeek: 5, startTime: '08:00', endTime: '18:00' }
      ]
    }
  });
  assert.equal(patchResponse.status, 200);

  const getResponse = await request('/api/v1/institutions/me', {
    token: tokens.administrative
  });
  assert.equal(getResponse.status, 200);
  const institution = await getResponse.json();
  assert.equal(institution.id, emulatorInstitutions[0].id);
  assert.equal(institution.email, 'staging@hospital.example');

  const persisted = await db.collection('institutions').doc(institution.id).get();
  assert.equal(persisted.data().address, 'Diagonal 74 1234, La Plata');
});

test('GI-24 persiste especialidades y profesionales dentro del horario institucional', async () => {
  const specialtyResponse = await request('/api/v1/specialties', {
    token: tokens.admin,
    method: 'POST',
    body: { name: 'Cardiologia' }
  });
  assert.equal(specialtyResponse.status, 201);
  const specialty = await specialtyResponse.json();

  const cuilBody = '2730123499';
  const professionalResponse = await request('/api/v1/professionals', {
    token: tokens.admin,
    method: 'POST',
    body: {
      firstName: 'Elena',
      lastName: 'Mendez',
      documentType: 'DNI',
      documentNumber: '30123499',
      cuil: `${cuilBody}${cuilCheckDigitFromBody(cuilBody)}`,
      birthDate: '15-03-1990',
      sex: 'F',
      licenseNumber: 'EMU-GI24-1',
      licenseJurisdiction: 'Buenos Aires',
      profession: 'medico',
      email: 'elena.gi24@example.test',
      phone: '',
      landline: '',
      specialtyIds: [specialty.id],
      userId: null,
      availability: [{ dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }]
    }
  });
  assert.equal(professionalResponse.status, 201);
  const professional = await professionalResponse.json();

  const persistedSpecialty = await db.collection('specialties').doc(specialty.id).get();
  const persistedProfessional = await db.collection('professionals').doc(professional.id).get();
  assert.equal(persistedSpecialty.data().institutionId, emulatorInstitutions[0].id);
  assert.deepEqual(persistedProfessional.data().specialtyIds, [specialty.id]);
  assert.deepEqual(persistedProfessional.data().availability, [
    { dayOfWeek: 1, startTime: '09:00', endTime: '11:00' }
  ]);

  const outsideHours = await request(
    `/api/v1/professionals/${professional.id}/availability`,
    {
      token: tokens.admin,
      method: 'PUT',
      body: {
        availability: [{ dayOfWeek: 1, startTime: '19:00', endTime: '20:00' }]
      }
    }
  );
  assert.equal(outsideHours.status, 400);

  const incompatibleInstitutionChange = await request('/api/v1/institutions/me', {
    token: tokens.admin,
    method: 'PATCH',
    body: { openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '10:00' }] }
  });
  assert.equal(incompatibleInstitutionChange.status, 409);

  const deactivateResponse = await request(`/api/v1/professionals/${professional.id}`, {
    token: tokens.admin,
    method: 'DELETE'
  });
  assert.equal(deactivateResponse.status, 200);
  assert.equal((await deactivateResponse.json()).active, false);
  assert.equal(
    (await db.collection('professionals').doc(professional.id).get()).data().active,
    false
  );
});

test('se bloquean escalamiento de perfil, roles legados y administración propia', async () => {
  const ownProfileUpdate = await request('/api/v1/users/me', {
    token: tokens.professional,
    method: 'PATCH',
    body: { displayName: 'Profesional actualizado', photoUrl: null }
  });
  assert.equal(ownProfileUpdate.status, 200);
  assert.equal((await ownProfileUpdate.json()).displayName, 'Profesional actualizado');

  const ownProfileEscalation = await request('/api/v1/users/me', {
    token: tokens.professional,
    method: 'PATCH',
    body: { role: 'admin' }
  });
  assert.equal(ownProfileEscalation.status, 400);

  const legacyAssignment = await request(`/api/v1/users/${pendingUid}/role`, {
    token: tokens.admin,
    method: 'PATCH',
    body: { role: 'user' }
  });
  assert.equal(legacyAssignment.status, 400);

  const ownAdminMutation = await request('/api/v1/users/admin-1/status', {
    token: tokens.admin,
    method: 'PATCH',
    body: { status: 'disabled' }
  });
  assert.equal(ownAdminMutation.status, 409);
  assert.equal((await ownAdminMutation.json()).code, 'SELF_ADMIN_MUTATION_FORBIDDEN');
});

test('una desalineación entre rol almacenado y Custom Claim falla cerrada', async () => {
  await request('/api/v1/users/me', { token: tokens.professional });
  await db.collection('users').doc('professional-1').update({ role: 'admin' });

  const response = await request('/api/v1/users', {
    token: tokens.professional
  });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'ROLE_CLAIM_MISMATCH');

  await db.collection('users').doc('professional-1').update({ role: 'professional' });
});

test('un usuario no puede leer ni modificar derivaciones de otro usuario', async () => {
  await request('/api/v1/users/me', { token: tokens.user });
  await request('/api/v1/users/me', { token: tokens.peer });

  const createdResponse = await request('/api/v1/referrals', {
    token: tokens.user,
    method: 'POST',
    body: referralBody(emulatorPatients[0].id, {
      destination: {
        healthsiteId: 'permission-isolation-site',
        name: 'Centro de prueba',
        address: 'Dirección de prueba'
      }
    })
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();

  const peerListResponse = await request('/api/v1/referrals', {
    token: tokens.peer
  });
  assert.equal(peerListResponse.status, 200);
  const peerList = await peerListResponse.json();
  assert.equal(peerList.some((referral) => referral.id === created.id), false);

  const foreignRead = await request(`/api/v1/referrals/${created.id}`, {
    token: tokens.peer
  });
  assert.equal(foreignRead.status, 403);

  const foreignPatch = await request(`/api/v1/referrals/${created.id}`, {
    token: tokens.peer,
    method: 'PATCH',
    body: { notes: 'cambio no autorizado' }
  });
  assert.equal(foreignPatch.status, 403);

  const foreignTransition = await request(
    `/api/v1/referrals/${created.id}/transitions`,
    {
      token: tokens.peer,
      method: 'POST',
      body: { to: 'submitted' }
    }
  );
  assert.equal(foreignTransition.status, 403);

  const foreignDelete = await request(`/api/v1/referrals/${created.id}`, {
    token: tokens.peer,
    method: 'DELETE'
  });
  assert.equal(foreignDelete.status, 403);
  assert.equal((await fetchReferralDoc(created.id)).status, 'draft');

  const ownerSubmit = await request(
    `/api/v1/referrals/${created.id}/transitions`,
    {
      token: tokens.user,
      method: 'POST',
      body: { to: 'submitted' }
    }
  );
  assert.equal(ownerSubmit.status, 200);

  const ownerAccept = await request(
    `/api/v1/referrals/${created.id}/transitions`,
    {
      token: tokens.user,
      method: 'POST',
      body: { to: 'accepted' }
    }
  );
  assert.equal(ownerAccept.status, 403);

  const adminRead = await request(`/api/v1/referrals/${created.id}`, {
    token: tokens.admin
  });
  assert.equal(adminRead.status, 200);
});

test('deshabilitar una cuenta revoca su token y bloquea tokens nuevos', async () => {
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const disableResponse = await request(
    `/api/v1/users/${pendingUid}/status`,
    {
      token: tokens.admin,
      method: 'PATCH',
      body: { status: 'disabled' }
    }
  );
  assert.equal(disableResponse.status, 200);
  const disabled = await disableResponse.json();
  assert.equal(disabled.status, 'disabled');
  assert.equal(disabled.active, false);

  const revokedResponse = await request('/api/v1/patients', {
    token: tokens.approvedPending
  });
  assert.equal(revokedResponse.status, 401);

  tokens.disabled = await signIn('pending@example.test', 'Pending1234!');
  const blockedResponse = await request('/api/v1/patients', {
    token: tokens.disabled
  });
  assert.equal(blockedResponse.status, 403);
  assert.equal((await blockedResponse.json()).code, 'ACCOUNT_DISABLED');
});

test('las reglas Firestore rechazan lecturas y escrituras directas para todo rol', async () => {
  const clientDbs = [
    rulesEnvironment.unauthenticatedContext().firestore(),
    rulesEnvironment
      .authenticatedContext('user-1', { role: 'user' })
      .firestore(),
    rulesEnvironment
      .authenticatedContext('admin-1', { role: 'admin' })
      .firestore(),
    rulesEnvironment
      .authenticatedContext('administrative-1', { role: 'administrative' })
      .firestore(),
    rulesEnvironment
      .authenticatedContext('professional-1', { role: 'professional' })
      .firestore()
  ];

  for (const clientDb of clientDbs) {
    await assertFails(getDoc(doc(clientDb, 'patients/patient-1')));
    await assertFails(getDoc(doc(clientDb, 'patients/patient-1/clinicalRecords/record-1')));
    await assertFails(getDoc(doc(clientDb, 'patients/patient-1/clinicalRecords/record-1/attachments/attachment-1')));
    await assertFails(getDoc(doc(clientDb, 'clinicalAccessAudit/event-1')));
    await assertFails(getDoc(doc(clientDb, 'users/user-1')));
    await assertFails(getDoc(doc(clientDb, 'referrals/referral-direct')));
    await assertFails(getDoc(doc(clientDb, 'institutions/inst-hospital-italiano')));
    await assertFails(getDoc(doc(clientDb, 'specialties/specialty-direct')));
    await assertFails(getDoc(doc(clientDb, 'professionals/professional-direct')));
    await assertFails(
      setDoc(doc(clientDb, 'users/role-escalation'), {
        role: 'admin',
        status: 'approved',
        active: true
      })
    );
    await assertFails(
      setDoc(doc(clientDb, 'patients/direct-write'), {
        fullName: 'Escritura no autorizada'
      })
    );
    await assertFails(
      setDoc(doc(clientDb, 'institutions/direct-write'), {
        name: 'Institución no autorizada'
      })
    );
    await assertFails(
      setDoc(doc(clientDb, 'specialties/direct-write'), {
        name: 'Especialidad no autorizada'
      })
    );
    await assertFails(
      setDoc(doc(clientDb, 'professionals/direct-write'), {
        firstName: 'Profesional no autorizado'
      })
    );
  }
});

test('GI-26 persiste historial y adjuntos privados sólo para el profesional relacionado', async () => {
  const path = '/api/v1/patients/patient-1/clinical-records';
  const accessStartsAt = new Date(Date.now() + 60 * 60 * 1000);
  await db.collection('appointments').doc('appt-seed-1').update({
    status: 'confirmed',
    startsAt: accessStartsAt.toISOString(),
    endsAt: new Date(accessStartsAt.getTime() + 30 * 60 * 1000).toISOString(),
    updatedAt: new Date().toISOString()
  });
  for (const token of [tokens.admin, tokens.administrative, tokens.user]) {
    const denied = await request(path, { token });
    assert.equal(denied.status, 403);
  }

  const createdResponse = await request(path, {
    token: tokens.professional,
    method: 'POST',
    body: {
      type: 'attention',
      content: 'GI26_SYNTHETIC evolución de integración',
      appointmentId: 'appt-seed-1'
    }
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.createdBy, 'professional-1');

  const persisted = await db.collection('patients').doc('patient-1')
    .collection('clinicalRecords').doc(created.id).get();
  assert.equal(persisted.exists, true);
  assert.equal(persisted.data().content, 'GI26_SYNTHETIC evolución de integración');

  const correctionResponse = await request(path, {
    token: tokens.professional,
    method: 'POST',
    body: {
      type: 'attention',
      content: 'GI26_SYNTHETIC evolución corregida',
      appointmentId: 'appt-seed-1',
      correctsRecordId: created.id
    }
  });
  assert.equal(correctionResponse.status, 201);
  assert.equal((await persisted.ref.get()).data().content, 'GI26_SYNTHETIC evolución de integración');

  const pdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]);
  const uploadResponse = await fetch(`${baseUrl}${path}/${created.id}/attachments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokens.professional}`,
      'Content-Type': 'application/pdf',
      'X-File-Name': 'GI26_SYNTHETIC.pdf'
    },
    body: pdf
  });
  assert.equal(uploadResponse.status, 201);
  const attachment = await uploadResponse.json();
  assert.equal(Object.hasOwn(attachment, 'path'), false);
  const persistedAttachment = await persisted.ref.collection('attachments').doc(attachment.id).get();
  assert.equal(persistedAttachment.exists, true);
  const storedPath = persistedAttachment.data().path;
  assert.equal(typeof storedPath, 'string');
  assert.equal(storedPath.startsWith('clinical/inst-hospital-italiano/patient-1/'), true);
  assert.equal((await bucket.file(storedPath).exists())[0], true);
  const unchangedRecord = (await persisted.ref.get()).data();
  assert.equal(Object.hasOwn(unchangedRecord, 'attachments'), false);
  assert.equal(Object.hasOwn(unchangedRecord, 'updatedAt'), false);

  const downloadResponse = await fetch(`${baseUrl}${path}/${created.id}/attachments/${attachment.id}/download`, {
    headers: { Authorization: `Bearer ${tokens.professional}` }
  });
  assert.equal(downloadResponse.status, 200);
  assert.deepEqual(Buffer.from(await downloadResponse.arrayBuffer()), pdf);

  const auditSnapshot = await db.collection('clinicalAccessAudit')
    .where('patientId', '==', 'patient-1').get();
  assert.equal(auditSnapshot.docs.some((item) => item.data().action === 'clinical-record.create'), true);
  assert.equal(auditSnapshot.docs.some((item) => item.data().action === 'clinical-attachment.download'), true);
  assert.equal(auditSnapshot.docs.some((item) => JSON.stringify(item.data()).includes('GI26_SYNTHETIC')), false);

  await bucket.file(storedPath).delete({ ignoreNotFound: true });
  await db.recursiveDelete(db.collection('patients').doc('patient-1').collection('clinicalRecords'));
});

test('las reglas Storage rechazan acceso directo a documentos clínicos para todo rol', async () => {
  const storages = [
    rulesEnvironment.unauthenticatedContext().storage(),
    rulesEnvironment.authenticatedContext('admin-1', { role: 'admin' }).storage(),
    rulesEnvironment.authenticatedContext('professional-1', { role: 'professional' }).storage()
  ];
  for (const storage of storages) {
    const clinicalRef = ref(storage, 'clinical/inst/patient/record/file.pdf');
    await assertFails(uploadBytes(clinicalRef, new Uint8Array([0x25, 0x50, 0x44, 0x46]), { contentType: 'application/pdf' }));
    await assertFails(getBytes(clinicalRef));
  }
});
