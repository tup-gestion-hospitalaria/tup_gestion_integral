import { DeploySmokeError, signInWithPassword } from './deploy-smoke.js';

const SYNTHETIC_PREFIX = 'GI25-STAGING-SMOKE';
const API_PREFIX = '/api/v1';

export async function validateStagingAppointments(options) {
  const {
    baseUrl,
    firebaseWebApiKey,
    email,
    password,
    fetchImplementation = globalThis.fetch,
    runId = `${Date.now()}`
  } = options;

  const token = await signInWithPassword({
    firebaseWebApiKey,
    email,
    password,
    fetchImplementation
  });
  const api = createApiClient(baseUrl, token, fetchImplementation);
  const checks = [];
  const appointmentsToCancel = new Map();
  const trackAppointment = (appointment) => {
    if (typeof appointment?.id === 'string' && appointment.id) {
      appointmentsToCancel.set(appointment.id, appointment);
    }
  };
  let syntheticPatient = null;
  let syntheticProfessional = null;
  let primaryError = null;

  try {
    const profile = await api.expect('/users/me', 200);
    if (profile.role !== 'admin' || profile.status !== 'approved' || profile.active === false) {
      throw new DeploySmokeError(
        'El smoke GI-25 requiere que la cuenta técnica disponible sea admin activa y aprobada.'
      );
    }
    checks.push('admin-permissions');

    const [institution, specialties] = await Promise.all([
      api.expect('/institutions/me', 200),
      api.expect('/specialties?active=true', 200)
    ]);
    const specialty = specialties.find((item) => item.active !== false);
    if (!specialty) {
      throw new DeploySmokeError('Staging necesita al menos una especialidad activa para GI-25.');
    }

    const schedule = buildSyntheticSchedule(institution.openingHours);
    const identity = syntheticIdentity(runId);
    syntheticPatient = await api.expect('/patients', 201, {
      method: 'POST',
      body: syntheticPatientPayload(identity)
    });
    assertSyntheticPatient(syntheticPatient, identity);

    syntheticProfessional = await api.expect('/professionals', 201, {
      method: 'POST',
      body: {
        firstName: 'Smoke',
        lastName: 'GI25',
        documentType: 'DNI',
        documentNumber: identity.documentNumber,
        cuil: identity.cuil,
        birthDate: '01-01-1990',
        sex: 'X',
        licenseNumber: `${SYNTHETIC_PREFIX}-${identity.suffix}`,
        licenseJurisdiction: 'Buenos Aires',
        profession: 'medico',
        email: `gi25-smoke-${identity.suffix}@example.test`,
        phone: '',
        landline: '',
        specialtyIds: [specialty.id],
        userId: null,
        availability: [schedule.availability],
        appointmentDurationMinutes: schedule.durationMinutes,
        active: true
      }
    });
    assertSyntheticProfessional(syntheticProfessional, specialty.id);

    const appointmentPayload = {
      professionalId: syntheticProfessional.id,
      specialtyId: specialty.id,
      patientId: syntheticPatient.id,
      startsAt: schedule.first.startsAt,
      endsAt: schedule.first.endsAt,
      reason: `${SYNTHETIC_PREFIX}:${identity.suffix}`,
      notes: 'Dato sintético descartable para validación automatizada de staging.'
    };

    let appointment = await api.expect('/appointments', 201, {
      method: 'POST',
      body: appointmentPayload
    });
    trackAppointment(appointment);
    assertAppointment(appointment, appointmentPayload, 'pending');

    const detail = await api.expect(`/appointments/${appointment.id}`, 200);
    const page = await api.expect(
      `/appointments?from=${schedule.date}&to=${schedule.date}&professionalId=${syntheticProfessional.id}`,
      200
    );
    if (detail.id !== appointment.id || !page.items?.some((item) => item.id === appointment.id)) {
      throw new DeploySmokeError('El turno sintético no pudo consultarse por detalle y listado.');
    }
    assertAppointment(detail, appointmentPayload, 'pending');
    checks.push('appointment-create-and-query');

    await api.expectError(
      '/appointments',
      409,
      'PROFESSIONAL_BUSY',
      { method: 'POST', body: appointmentPayload },
      trackAppointment
    );
    checks.push('overlap-rejected');

    await api.expectError(
      '/appointments',
      404,
      'SPECIALTY_NOT_FOUND',
      {
        method: 'POST',
        body: {
          ...appointmentPayload,
          specialtyId: `${SYNTHETIC_PREFIX}-missing`,
          startsAt: schedule.second.startsAt,
          endsAt: schedule.second.endsAt
        }
      },
      trackAppointment
    );
    checks.push('specialty-rejected');

    await api.expectError(
      '/appointments',
      409,
      'OUTSIDE_AVAILABILITY',
      {
        method: 'POST',
        body: {
          ...appointmentPayload,
          startsAt: schedule.outside.startsAt,
          endsAt: schedule.outside.endsAt
        }
      },
      trackAppointment
    );
    checks.push('institution-and-professional-hours');

    appointment = await api.expect(`/appointments/${appointment.id}`, 200, {
      method: 'PATCH',
      body: {
        startsAt: schedule.second.startsAt,
        endsAt: schedule.second.endsAt,
        version: appointment.version
      }
    });
    trackAppointment(appointment);
    assertAppointment(
      appointment,
      { ...appointmentPayload, startsAt: schedule.second.startsAt, endsAt: schedule.second.endsAt },
      'pending'
    );
    checks.push('appointment-rescheduled');

    await api.expectError(
      `/professionals/${syntheticProfessional.id}/availability`,
      409,
      'APPOINTMENT_AVAILABILITY_CONFLICT',
      { method: 'PUT', body: { availability: [] } }
    );
    checks.push('existing-appointment-protected');

    appointment = await cancelAppointment(api, appointment);
    trackAppointment(appointment);
    assertAppointment(appointment, appointmentPayload, 'cancelled', {
      startsAt: schedule.second.startsAt,
      endsAt: schedule.second.endsAt
    });

    let replacement = await api.expect('/appointments', 201, {
      method: 'POST',
      body: {
        ...appointmentPayload,
        startsAt: schedule.second.startsAt,
        endsAt: schedule.second.endsAt
      }
    });
    trackAppointment(replacement);
    assertAppointment(
      replacement,
      { ...appointmentPayload, startsAt: schedule.second.startsAt, endsAt: schedule.second.endsAt },
      'pending'
    );
    replacement = await cancelAppointment(api, replacement);
    trackAppointment(replacement);
    assertAppointment(replacement, appointmentPayload, 'cancelled', {
      startsAt: schedule.second.startsAt,
      endsAt: schedule.second.endsAt
    });
    checks.push('appointment-cancelled-and-slot-released');
  } catch (error) {
    primaryError = error;
  }

  const cleanupErrors = [];
  for (const appointment of appointmentsToCancel.values()) {
    if (appointment && !['cancelled', 'attended', 'absent'].includes(appointment.status)) {
      try {
        await cancelAppointment(api, appointment);
      } catch {
        cleanupErrors.push('appointment');
      }
    }
  }
  if (syntheticProfessional?.id) {
    try {
      await api.expect(`/professionals/${syntheticProfessional.id}`, 200, { method: 'DELETE' });
    } catch {
      cleanupErrors.push('professional');
    }
  }
  if (syntheticPatient?.id) {
    try {
      await api.expect(`/patients/${syntheticPatient.id}?version=${syntheticPatient.version}`, 204, {
        method: 'DELETE'
      });
    } catch {
      cleanupErrors.push('patient');
    }
  }

  if (cleanupErrors.length > 0) {
    const functionalFailure = primaryError
      ? `${errorMessage(primaryError)} `
      : '';
    throw new DeploySmokeError(
      `${functionalFailure}Falló la limpieza segura de recursos sintéticos: ${cleanupErrors.join(', ')}.`
    );
  }
  if (primaryError) {
    throw primaryError;
  }
  checks.push('synthetic-cleanup');

  return { role: 'admin', checks, syntheticPrefix: SYNTHETIC_PREFIX };
}

function syntheticPatientPayload(identity) {
  return {
    fullName: 'Paciente GI25',
    lastName: SYNTHETIC_PREFIX,
    documentNumber: `4${identity.suffix}`,
    birthDate: '01-01-1990',
    email: `gi25-smoke-patient-${identity.suffix}@example.test`,
    phone: '',
    contactPreference: '',
    contactHours: '',
    city: 'Buenos Aires',
    country: 'Argentina',
    privateCare: true,
    insuranceName: '',
    affiliateNumber: '',
    plan: '',
    picture: '',
    active: true
  };
}

function assertSyntheticPatient(patient, identity) {
  if (
    typeof patient?.id !== 'string' ||
    patient.version !== 1 ||
    patient.active !== true ||
    patient.lastName !== SYNTHETIC_PREFIX ||
    patient.documentNumber !== `4${identity.suffix}`
  ) {
    throw new DeploySmokeError('POST /patients no respetó el contrato del paciente sintético.');
  }
}

function assertSyntheticProfessional(professional, specialtyId) {
  if (
    typeof professional?.id !== 'string' ||
    professional.active !== true ||
    !professional.specialtyIds?.includes(specialtyId) ||
    !professional.licenseNumber?.startsWith(SYNTHETIC_PREFIX)
  ) {
    throw new DeploySmokeError('POST /professionals no respetó el contrato esperado.');
  }
}

function assertAppointment(appointment, payload, status, overrides = {}) {
  const expected = { ...payload, ...overrides };
  if (
    typeof appointment?.id !== 'string' ||
    appointment.professionalId !== expected.professionalId ||
    appointment.specialtyId !== expected.specialtyId ||
    appointment.patientId !== expected.patientId ||
    appointment.startsAt !== expected.startsAt ||
    appointment.endsAt !== expected.endsAt ||
    appointment.status !== status ||
    !Number.isInteger(appointment.version) ||
    appointment.version < 1
  ) {
    throw new DeploySmokeError('La respuesta de turnos no respetó el contrato OpenAPI de GI-25.');
  }
}

function errorMessage(error) {
  return error instanceof Error && error.message
    ? `Falló la validación funcional: ${error.message}`
    : 'Falló la validación funcional.';
}

function createApiClient(baseUrl, token, fetchImplementation) {
  const root = `${String(baseUrl).replace(/\/$/, '')}${API_PREFIX}`;

  async function request(path, { method = 'GET', body } = {}) {
    let response;
    try {
      response = await fetchImplementation(`${root}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
    } catch {
      throw new DeploySmokeError(`No se pudo conectar al endpoint GI-25 ${method} ${path}.`);
    }
    let responseBody = null;
    try {
      responseBody = await response.json();
    } catch {
      // Algunas respuestas exitosas pueden no contener JSON.
    }
    return { status: response.status, body: responseBody };
  }

  return {
    async expect(path, status, options) {
      const result = await request(path, options);
      if (result.status !== status) {
        throw new DeploySmokeError(
          `${options?.method ?? 'GET'} ${path} respondió HTTP ${result.status}; se esperaba ${status}.`
        );
      }
      return result.body;
    },
    async expectError(path, status, code, options, trackUnexpectedCreation) {
      const result = await request(path, options);
      if (result.status >= 200 && result.status < 300) {
        trackUnexpectedCreation?.(result.body);
      }
      if (result.status !== status || result.body?.code !== code) {
        throw new DeploySmokeError(
          `${options?.method ?? 'GET'} ${path} no rechazó con HTTP ${status} y código ${code}.`
        );
      }
      return result.body;
    }
  };
}

async function cancelAppointment(api, appointment) {
  return api.expect(`/appointments/${appointment.id}/transitions`, 200, {
    method: 'POST',
    body: { status: 'cancelled', version: appointment.version, reason: 'Limpieza smoke GI-25' }
  });
}

function buildSyntheticSchedule(openingHours) {
  const candidates = (openingHours ?? [])
    .map((slot) => ({
      ...slot,
      startMinutes: timeToMinutes(slot.startTime),
      endMinutes: timeToMinutes(slot.endTime)
    }))
    .filter((slot) => Number.isInteger(slot.startMinutes) && Number.isInteger(slot.endMinutes));

  for (const slot of candidates) {
    for (const durationMinutes of [30, 20, 15]) {
      if (slot.endMinutes - slot.startMinutes < durationMinutes * 4) continue;
      const date = nextDateForDay(slot.dayOfWeek, 30);
      const availabilityEnd = slot.startMinutes + durationMinutes * 3;
      return {
        date,
        durationMinutes,
        availability: {
          dayOfWeek: slot.dayOfWeek,
          startTime: minutesToTime(slot.startMinutes),
          endTime: minutesToTime(availabilityEnd)
        },
        first: interval(date, slot.startMinutes, durationMinutes),
        second: interval(date, slot.startMinutes + durationMinutes, durationMinutes),
        outside: interval(date, availabilityEnd, durationMinutes)
      };
    }
  }
  throw new DeploySmokeError('La institución no tiene una franja apta para el smoke GI-25.');
}

function syntheticIdentity(runId) {
  const digits = String(runId).replace(/\D/g, '').slice(-7).padStart(7, '0');
  const documentNumber = `3${digits}`;
  const cuilBase = `20${documentNumber}`;
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = [...cuilBase].reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
  const remainder = 11 - (sum % 11);
  const checkDigit = remainder === 11 ? 0 : remainder === 10 ? 9 : remainder;
  return { documentNumber, cuil: `${cuilBase}${checkDigit}`, suffix: digits };
}

function nextDateForDay(dayOfWeek, minimumDays) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + minimumDays);
  const target = dayOfWeek % 7;
  const delta = (target - date.getUTCDay() + 7) % 7;
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function interval(date, startMinutes, durationMinutes) {
  return {
    startsAt: new Date(`${date}T${minutesToTime(startMinutes)}:00-03:00`).toISOString(),
    endsAt: new Date(
      `${date}T${minutesToTime(startMinutes + durationMinutes)}:00-03:00`
    ).toISOString()
  };
}

function timeToMinutes(value) {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

function minutesToTime(value) {
  const hour = Math.floor(value / 60);
  const minute = value % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
