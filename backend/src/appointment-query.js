import { APPOINTMENT_STATUSES } from './appointment-schema.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_RANGE_DAYS = 31;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseDateParam(value, label) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return { ok: false, message: `El parámetro "${label}" debe tener formato YYYY-MM-DD.` };
  }

  const [year, month, day] = value.split('-').map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const reconstructed = new Date(utc);
  if (
    reconstructed.getUTCFullYear() !== year ||
    reconstructed.getUTCMonth() !== month - 1 ||
    reconstructed.getUTCDate() !== day
  ) {
    return { ok: false, message: `El parámetro "${label}" no es una fecha válida.` };
  }

  return { ok: true, value };
}

function dayDiffInclusive(from, to) {
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function parseAppointmentListQuery(query) {
  const pageRaw = query.page ?? `${DEFAULT_PAGE}`;
  const limitRaw = query.limit ?? `${DEFAULT_LIMIT}`;

  if (!/^\d+$/.test(pageRaw)) {
    return { ok: false, status: 400, message: 'El parámetro "page" debe ser un entero positivo.' };
  }

  if (!/^\d+$/.test(limitRaw)) {
    return { ok: false, status: 400, message: 'El parámetro "limit" debe ser un entero positivo.' };
  }

  const page = Number(pageRaw);
  const limit = Number(limitRaw);

  if (page < 1) {
    return { ok: false, status: 400, message: 'El parámetro "page" debe ser un entero positivo.' };
  }

  if (limit < 1) {
    return { ok: false, status: 400, message: 'El parámetro "limit" debe ser un entero positivo.' };
  }

  if (limit > MAX_LIMIT) {
    return {
      ok: false,
      status: 413,
      message: `El parámetro "limit" no puede superar ${MAX_LIMIT}.`
    };
  }

  const hasFrom = query.from !== undefined;
  const hasTo = query.to !== undefined;
  if (hasFrom !== hasTo) {
    return {
      ok: false,
      status: 400,
      message: 'Los parámetros "from" y "to" deben enviarse juntos.'
    };
  }

  let from;
  let to;
  if (hasFrom) {
    const parsedFrom = parseDateParam(query.from, 'from');
    if (!parsedFrom.ok) {
      return { ok: false, status: 400, message: parsedFrom.message };
    }
    from = parsedFrom.value;

    const parsedTo = parseDateParam(query.to, 'to');
    if (!parsedTo.ok) {
      return { ok: false, status: 400, message: parsedTo.message };
    }
    to = parsedTo.value;

    if (from > to) {
      return { ok: false, status: 400, message: '"from" no puede ser posterior a "to".' };
    }

    const span = dayDiffInclusive(from, to);
    if (span > MAX_RANGE_DAYS) {
      return {
        ok: false,
        status: 400,
        message: `El rango de fechas no puede superar ${MAX_RANGE_DAYS} días.`
      };
    }
  }

  let professionalId;
  if (query.professionalId !== undefined) {
    if (typeof query.professionalId !== 'string' || query.professionalId.trim().length === 0) {
      return { ok: false, status: 400, message: 'El parámetro "professionalId" debe ser texto.' };
    }
    professionalId = query.professionalId.trim();
  }

  let patientId;
  if (query.patientId !== undefined) {
    if (typeof query.patientId !== 'string' || query.patientId.trim().length === 0) {
      return { ok: false, status: 400, message: 'El parámetro "patientId" debe ser texto.' };
    }
    patientId = query.patientId.trim();
  }

  let specialtyId;
  if (query.specialtyId !== undefined) {
    if (typeof query.specialtyId !== 'string' || query.specialtyId.trim().length === 0) {
      return { ok: false, status: 400, message: 'El parámetro "specialtyId" debe ser texto.' };
    }
    specialtyId = query.specialtyId.trim();
  }

  let status;
  if (query.status !== undefined) {
    if (!APPOINTMENT_STATUSES.includes(query.status)) {
      return { ok: false, status: 400, message: 'El parámetro "status" no es válido.' };
    }
    status = query.status;
  }

  if (!hasFrom && !professionalId && !patientId) {
    return {
      ok: false,
      status: 400,
      message: 'Debe indicar un rango from/to o filtrar por professionalId o patientId.'
    };
  }

  return {
    ok: true,
    value: {
      page,
      limit,
      from,
      to,
      professionalId,
      specialtyId,
      patientId,
      status
    }
  };
}

export function filterAndPaginateAppointments(appointments, query, options = {}) {
  let filtered = [...appointments];
  const professionalIdsForSpecialty = options.professionalIdsForSpecialty;

  if (query.from && query.to) {
    filtered = filtered.filter(
      (item) => item.date >= query.from && item.date <= query.to
    );
  }

  if (query.professionalId) {
    filtered = filtered.filter((item) => item.professionalId === query.professionalId);
  }

  if (query.patientId) {
    filtered = filtered.filter((item) => item.patientId === query.patientId);
  }

  if (query.specialtyId) {
    filtered = filtered.filter((item) => {
      if (item.specialtyId === query.specialtyId) {
        return true;
      }
      if (
        item.specialtyId == null &&
        professionalIdsForSpecialty instanceof Set &&
        professionalIdsForSpecialty.has(item.professionalId)
      ) {
        return true;
      }
      return false;
    });
  }

  if (query.status) {
    filtered = filtered.filter((item) => item.status === query.status);
  }

  filtered.sort((left, right) => {
    const byStart = left.startsAt.localeCompare(right.startsAt);
    if (byStart !== 0) {
      return byStart;
    }
    return left.id.localeCompare(right.id);
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const start = (query.page - 1) * query.limit;
  const items = filtered.slice(start, start + query.limit);

  return {
    items,
    page: query.page,
    limit: query.limit,
    total,
    totalPages
  };
}
