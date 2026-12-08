export const DAYS_OF_WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
];

const DAY_LABELS_ES = {
  monday: 'lunes',
  tuesday: 'martes',
  wednesday: 'miércoles',
  thursday: 'jueves',
  friday: 'viernes',
  saturday: 'sábado',
  sunday: 'domingo'
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE_PATTERN = /^[+\d\s().-]{5,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_SLOTS_PER_DAY = 6;

export function toMinutes(hhmm) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

export function createDefaultSchedule() {
  const schedule = {};
  for (const day of DAYS_OF_WEEK) {
    schedule[day] = { enabled: false, slots: [] };
  }
  return schedule;
}

export function createDefaultInstitutionSettings() {
  return {
    id: 'default',
    name: '',
    address: '',
    phone: '',
    email: '',
    schedule: createDefaultSchedule(),
    configured: false,
    updatedAt: null,
    updatedBy: null
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateDaySchedule(day, rawDay) {
  const label = DAY_LABELS_ES[day] ?? day;
  if (!isPlainObject(rawDay)) {
    return { ok: false, message: `La configuración del día ${label} es inválida.` };
  }

  if (typeof rawDay.enabled !== 'boolean') {
    return {
      ok: false,
      message: `El estado habilitado del día ${label} debe ser booleano.`
    };
  }

  if (!Array.isArray(rawDay.slots)) {
    return {
      ok: false,
      message: `Las franjas horarias del día ${label} deben ser una lista.`
    };
  }

  if (rawDay.slots.length > MAX_SLOTS_PER_DAY) {
    return {
      ok: false,
      message: `El día ${label} supera el máximo de ${MAX_SLOTS_PER_DAY} franjas horarias.`
    };
  }

  if (!rawDay.enabled) {
    return { ok: true, value: { enabled: false, slots: [] } };
  }

  if (rawDay.slots.length === 0) {
    return {
      ok: false,
      message: `El día ${label} está habilitado y requiere al menos una franja horaria.`
    };
  }

  const normalizedSlots = [];
  for (const slot of rawDay.slots) {
    if (!isPlainObject(slot)) {
      return { ok: false, message: `Franja horaria inválida en ${label}.` };
    }
    const open = typeof slot.open === 'string' ? slot.open.trim() : '';
    const close = typeof slot.close === 'string' ? slot.close.trim() : '';

    if (!TIME_PATTERN.test(open) || !TIME_PATTERN.test(close)) {
      return {
        ok: false,
        message: `Las horas de ${label} deben tener formato HH:mm.`
      };
    }

    if (toMinutes(open) >= toMinutes(close)) {
      return {
        ok: false,
        message: `En ${label}, la hora de apertura (${open}) debe ser menor que la de cierre (${close}).`
      };
    }

    normalizedSlots.push({ open, close });
  }

  normalizedSlots.sort((a, b) => toMinutes(a.open) - toMinutes(b.open));

  for (let i = 1; i < normalizedSlots.length; i += 1) {
    const prev = normalizedSlots[i - 1];
    const curr = normalizedSlots[i];
    if (toMinutes(curr.open) < toMinutes(prev.close)) {
      return {
        ok: false,
        message: `El día ${label} tiene franjas horarias solapadas (${prev.open}-${prev.close} y ${curr.open}-${curr.close}).`
      };
    }
  }

  return { ok: true, value: { enabled: true, slots: normalizedSlots } };
}

export function validateInstitutionSettings(payload) {
  if (!isPlainObject(payload)) {
    return { ok: false, message: 'El cuerpo de la solicitud debe ser un objeto JSON.' };
  }

  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    return {
      ok: false,
      message: 'El nombre de la institución debe tener entre 2 y 120 caracteres.'
    };
  }

  const address = typeof payload.address === 'string' ? payload.address.trim() : '';
  if (address.length < 3 || address.length > 200) {
    return {
      ok: false,
      message: 'La dirección debe tener entre 3 y 200 caracteres.'
    };
  }

  const phone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
  if (!PHONE_PATTERN.test(phone)) {
    return {
      ok: false,
      message: 'El teléfono institucional debe tener entre 5 y 30 caracteres válidos.'
    };
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return {
      ok: false,
      message: 'El correo institucional no tiene un formato válido.'
    };
  }

  if (!isPlainObject(payload.schedule)) {
    return {
      ok: false,
      message: 'Los horarios de atención deben enviarse como un objeto por día de semana.'
    };
  }

  const schedule = {};
  for (const day of DAYS_OF_WEEK) {
    const result = validateDaySchedule(day, payload.schedule[day]);
    if (!result.ok) {
      return result;
    }
    schedule[day] = result.value;
  }

  return {
    ok: true,
    value: {
      name,
      address,
      phone,
      email,
      schedule
    }
  };
}
