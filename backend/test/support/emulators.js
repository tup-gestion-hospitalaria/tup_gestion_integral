import { attachIntervalFields } from '../../src/appointment-availability.js';
import { parseAppointmentInterval } from '../../src/appointment-datetime.js';
import { auth, db } from '../../src/firebase.js';
import { FirestoreProfessionalStore } from '../../src/firestore-professional-store.js';
import {
  EMULATOR_PROJECT_ID,
  emulatorInstitutions,
  emulatorPatients,
  emulatorProfessionals,
  emulatorSpecialties,
  emulatorUsers
} from '../fixtures/emulator-data.js';

const APPOINTMENT_TIMEZONE = 'America/Argentina/Buenos_Aires';
const INSTITUTION_ID = 'inst-hospital-italiano';
const INSTITUTION_MEMBER_UIDS = new Set(['admin-1', 'administrative-1', 'professional-1']);
const EMULATOR_USER_AUDIT = {
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'system',
  updatedBy: 'system'
};

export function assertEmulatorEnvironment() {
  if (
    !process.env.FIRESTORE_EMULATOR_HOST ||
    !process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    !process.env.FIREBASE_STORAGE_EMULATOR_HOST
  ) {
    throw new Error(
      'Este comando requiere FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST y FIREBASE_STORAGE_EMULATOR_HOST.'
    );
  }

  const projectId =
    process.env.GCLOUD_PROJECT ?? process.env.FIREBASE_PROJECT_ID;

  if (projectId !== EMULATOR_PROJECT_ID || !projectId.startsWith('demo-')) {
    throw new Error(
      `Proyecto inseguro para fixtures: ${projectId ?? '(sin definir)'}.`
    );
  }
}

async function clearAuth() {
  while (true) {
    const result = await auth.listUsers(1000);
    const uids = result.users.map((user) => user.uid);

    if (uids.length === 0) {
      return;
    }

    await auth.deleteUsers(uids);
  }
}

async function clearFirestore() {
  const collections = await db.listCollections();

  for (const collection of collections) {
    await db.recursiveDelete(collection);
  }
}

function formatYmdArgentina(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APPOINTMENT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

function addDaysYmd(ymd, days) {
  const base = new Date(`${ymd}T12:00:00`);
  base.setDate(base.getDate() + days);
  return formatYmdArgentina(base);
}

function dayOfWeekAr(ymd) {
  const day = new Date(`${ymd}T12:00:00`).getDay();
  return day === 0 ? 7 : day;
}

function nthBusinessDayYmd(startYmd, index) {
  let cursor = startYmd;
  let count = 0;

  while (count <= index) {
    if (dayOfWeekAr(cursor) >= 1 && dayOfWeekAr(cursor) <= 5) {
      if (count === index) {
        return cursor;
      }
      count += 1;
    }
    cursor = addDaysYmd(cursor, 1);
  }

  return cursor;
}

function timeToMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function bookableTimesForProfessional(professional, dayOfWeek) {
  const duration = professional.appointmentDurationMinutes ?? 30;
  const slots = (professional.availability ?? []).filter(
    (item) => item.dayOfWeek === dayOfWeek
  );
  const times = [];

  for (const slot of slots) {
    for (
      let start = timeToMinutes(slot.startTime);
      start + duration <= timeToMinutes(slot.endTime);
      start += duration
    ) {
      times.push(minutesToTime(start));
    }
  }

  return times;
}

function slotIso(ymd, hm) {
  return new Date(`${ymd}T${hm}:00-03:00`).toISOString();
}

function buildSeedAppointment({
  id,
  professional,
  patientId,
  ymd,
  startTime,
  status,
  notes
}) {
  const duration = professional.appointmentDurationMinutes ?? 30;
  const startsAt = slotIso(ymd, startTime);
  const endsAt = new Date(
    new Date(startsAt).getTime() + duration * 60_000
  ).toISOString();

  const parsed = parseAppointmentInterval(startsAt, endsAt);
  if (!parsed.ok) {
    throw new Error(parsed.message);
  }

  const audit = {
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  };

  const specialtyId =
    Array.isArray(professional.specialtyIds) && professional.specialtyIds.length > 0
      ? professional.specialtyIds[0]
      : null;

  return attachIntervalFields(
    {
      id,
      institutionId: INSTITUTION_ID,
      professionalId: professional.id,
      specialtyId,
      patientId,
      status,
      reason: null,
      notes,
      version: 1,
      ...audit
    },
    parsed.value
  );
}

function buildEmulatorAppointments() {
  const today = formatYmdArgentina(new Date());
  const business0 = nthBusinessDayYmd(today, 0);
  const business1 = nthBusinessDayYmd(today, 1);
  const business2 = nthBusinessDayYmd(today, 2);

  const patientIds = emulatorPatients.map((item) => item.id);
  let patientIndex = 0;
  const nextPatient = () => {
    const id = patientIds[patientIndex % patientIds.length];
    patientIndex += 1;
    return id;
  };

  const appointments = [];
  let serial = 1;
  const push = (entry) => {
    appointments.push(entry);
    serial += 1;
  };

  for (const professional of emulatorProfessionals) {
    const dayOfWeek = dayOfWeekAr(business0);
    const times = bookableTimesForProfessional(professional, dayOfWeek);
    if (times.length === 0) {
      continue;
    }
    push(
      buildSeedAppointment({
        id: `appt-seed-${serial}`,
        professional,
        patientId: nextPatient(),
        ymd: business0,
        startTime: times[0],
        status: 'confirmed',
        notes: 'Control de rutina (seed)'
      })
    );
    if (times[1]) {
      push(
        buildSeedAppointment({
          id: `appt-seed-${serial}`,
          professional,
          patientId: nextPatient(),
          ymd: business0,
          startTime: times[1],
          status: 'pending',
          notes: null
        })
      );
    }
  }

  for (const professional of emulatorProfessionals) {
    const dayOfWeek = dayOfWeekAr(business1);
    for (const startTime of bookableTimesForProfessional(professional, dayOfWeek)) {
      push(
        buildSeedAppointment({
          id: `appt-seed-${serial}`,
          professional,
          patientId: nextPatient(),
          ymd: business1,
          startTime,
          status: 'confirmed',
          notes: 'Día completo para pruebas'
        })
      );
    }
  }

  for (const professional of emulatorProfessionals) {
    const dayOfWeek = dayOfWeekAr(business2);
    const times = bookableTimesForProfessional(professional, dayOfWeek);
    if (times.length === 0) {
      continue;
    }

    push(
      buildSeedAppointment({
        id: `appt-seed-${serial}`,
        professional,
        patientId: nextPatient(),
        ymd: business2,
        startTime: times[0],
        status: 'confirmed',
        notes: 'Primera hora reservada'
      })
    );

    if (times[2]) {
      push(
        buildSeedAppointment({
          id: `appt-seed-${serial}`,
          professional,
          patientId: nextPatient(),
          ymd: business2,
          startTime: times[2],
          status: 'cancelled',
          notes: 'Cancelado; el hueco queda libre'
        })
      );
    }
  }

  const minAppointments = 100;
  const fillerStatuses = ['confirmed', 'pending', 'cancelled'];
  let businessDayIndex = 3;
  let professionalIndex = 0;
  let slotCursor = 0;

  while (appointments.length < minAppointments) {
    const professional = emulatorProfessionals[professionalIndex];
    const ymd = nthBusinessDayYmd(today, businessDayIndex);
    const times = bookableTimesForProfessional(
      professional,
      dayOfWeekAr(ymd)
    );

    if (times.length === 0) {
      professionalIndex = (professionalIndex + 1) % emulatorProfessionals.length;
      if (professionalIndex === 0) {
        businessDayIndex += 1;
        slotCursor = 0;
      }
      continue;
    }

    const startTime = times[slotCursor % times.length];
    push(
      buildSeedAppointment({
        id: `appt-seed-${serial}`,
        professional,
        patientId: nextPatient(),
        ymd,
        startTime,
        status: fillerStatuses[appointments.length % fillerStatuses.length],
        notes: appointments.length % 3 === 0 ? 'Turno de prueba (seed extendido)' : null
      })
    );

    slotCursor += 1;
    professionalIndex = (professionalIndex + 1) % emulatorProfessionals.length;
    if (professionalIndex === 0) {
      businessDayIndex += 1;
      slotCursor = 0;
    }
  }

  if (appointments.length < minAppointments) {
    throw new Error(
      `El seed del emulador no alcanzó ${minAppointments} turnos (tiene ${appointments.length}).`
    );
  }

  return appointments;
}

export async function resetAndSeedEmulators() {
  assertEmulatorEnvironment();
  await Promise.all([clearAuth(), clearFirestore()]);

  for (const user of emulatorUsers) {
    const { role, ...userData } = user;
    const createdUser = await auth.createUser(userData);
    await auth.setCustomUserClaims(createdUser.uid, { role });
  }

  const batch = db.batch();

  for (const user of emulatorUsers) {
    const { uid, email, displayName, role } = user;
    batch.set(db.collection('users').doc(uid), {
      email,
      displayName,
      photoUrl: null,
      role,
      status: 'approved',
      active: true,
      institutionId: INSTITUTION_MEMBER_UIDS.has(uid) ? INSTITUTION_ID : null,
      ...EMULATOR_USER_AUDIT
    });
  }

  for (const { id, ...patient } of emulatorPatients) {
    batch.set(db.collection('patients').doc(id), patient);
    batch.set(db.collection('patientDocuments').doc(patient.documentNumber), {
      patientId: id
    });
  }

  for (const { id, ...institution } of emulatorInstitutions) {
    batch.set(db.collection('institutions').doc(id), institution);
  }

  for (const { id, ...specialty } of emulatorSpecialties) {
    batch.set(db.collection('specialties').doc(id), specialty);
  }

  await batch.commit();

  const professionalStore = new FirestoreProfessionalStore(db);
  for (const { id, ...professional } of emulatorProfessionals) {
    await professionalStore.insert(id, professional);
  }

  const appointments = buildEmulatorAppointments();
  const appointmentBatch = db.batch();
  for (const appointment of appointments) {
    appointmentBatch.set(db.collection('appointments').doc(appointment.id), appointment);
  }
  await appointmentBatch.commit();

  return {
    users: emulatorUsers.length,
    patients: emulatorPatients.length,
    institutions: emulatorInstitutions.length,
    professionals: emulatorProfessionals.length,
    appointments: appointments.length
  };
}
