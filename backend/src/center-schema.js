const EMAIL_PATTERN =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export const CENTER_BUSINESS_FIELDS = [
  'name',
  'address',
  'city',
  'phone',
  'email',
  'services',
  'active'
];

function collapseSpaces(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizePhone(value) {
  return String(value ?? '').trim().replace(/\D/g, '');
}

function normalizeServices(values) {
  const normalized = values.map((value) => collapseSpaces(value));
  return [...new Set(normalized.map((value) => value.toLowerCase()))].map((key) =>
    normalized.find((value) => value.toLowerCase() === key)
  );
}

function normalizeCenterSlice(data) {
  const value = {};

  if (data.name !== undefined) value.name = collapseSpaces(data.name);
  if (data.address !== undefined) value.address = collapseSpaces(data.address);
  if (data.city !== undefined) value.city = collapseSpaces(data.city);
  if (data.phone !== undefined) value.phone = normalizePhone(data.phone);
  if (data.email !== undefined) value.email = String(data.email).trim().toLowerCase();
  if (data.services !== undefined) {
    if (!Array.isArray(data.services)) {
      return { ok: false, message: 'La propiedad "services" debe ser un arreglo.' };
    }
    value.services = normalizeServices(data.services);
  }
  if (data.active !== undefined) value.active = data.active;

  return { ok: true, value };
}

function validateCenterFields(value, { requireAll = false } = {}) {
  const fields = requireAll ? CENTER_BUSINESS_FIELDS : Object.keys(value);

  for (const field of fields) {
    if (field === 'active') {
      if (value.active !== undefined && typeof value.active !== 'boolean') {
        return { ok: false, message: 'La propiedad "active" debe ser booleana.' };
      }
      continue;
    }

    if (field === 'phone') {
      const phone = value.phone ?? '';
      if (phone && (phone.length < 6 || phone.length > 20)) {
        return {
          ok: false,
          message: 'La propiedad "phone" debe tener entre 6 y 20 dígitos.'
        };
      }
      continue;
    }

    if (field === 'email') {
      const email = value.email ?? '';
      if (email && !EMAIL_PATTERN.test(email)) {
        return { ok: false, message: 'La propiedad "email" no es válida.' };
      }
      continue;
    }

    if (field === 'services') {
      const services = value.services ?? [];
      if (services.length > 20) {
        return {
          ok: false,
          message: 'La propiedad "services" no puede superar 20 servicios.'
        };
      }
      if (services.some((service) => service.length < 2 || service.length > 80)) {
        return {
          ok: false,
          message: 'Cada servicio debe tener entre 2 y 80 caracteres.'
        };
      }
      continue;
    }

    const current = value[field];
    const limits = {
      name: [2, 120],
      address: [3, 300],
      city: [2, 120]
    };
    const [minimum, maximum] = limits[field];
    if (typeof current !== 'string' || current.length < minimum || current.length > maximum) {
      return {
        ok: false,
        message: `La propiedad "${field}" debe tener entre ${minimum} y ${maximum} caracteres.`
      };
    }
  }

  return { ok: true, value };
}

function validateCenterData(data, { requireAll }) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const keys = Object.keys(data);
  const unknown = keys.find((key) => !CENTER_BUSINESS_FIELDS.includes(key));
  if (unknown) {
    return { ok: false, message: `La propiedad "${unknown}" no está permitida.` };
  }

  if (requireAll) {
    for (const field of ['name', 'address', 'city']) {
      if (data[field] === undefined) {
        return { ok: false, message: `La propiedad "${field}" es obligatoria.` };
      }
    }
  } else if (keys.length === 0) {
    return { ok: false, message: 'No hay campos para actualizar.' };
  }

  const normalized = normalizeCenterSlice(
    requireAll
      ? {
          ...data,
          phone: data.phone ?? '',
          email: data.email ?? '',
          services: data.services ?? [],
          active: data.active !== undefined ? data.active : true
        }
      : data
  );
  if (!normalized.ok) {
    return normalized;
  }

  return validateCenterFields(normalized.value, { requireAll });
}

export function validateCenterCreate(data) {
  return validateCenterData(data, { requireAll: true });
}

export function validateCenterPatch(data) {
  return validateCenterData(data, { requireAll: false });
}

export function parseCenterListQuery(query) {
  let active;
  if (query.active !== undefined) {
    if (query.active !== 'true' && query.active !== 'false') {
      return { ok: false, message: 'El parámetro "active" debe ser "true" o "false".' };
    }
    active = query.active === 'true';
  }

  return {
    ok: true,
    value: {
      active,
      q: typeof query.q === 'string' ? query.q.trim().toLowerCase() : ''
    }
  };
}
