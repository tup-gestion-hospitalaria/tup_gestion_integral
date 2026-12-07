export const SPECIALTY_BUSINESS_FIELDS = ['name', 'active'];

export function createAuditFields(actorId, now = new Date().toISOString()) {
  return {
    createdAt: now,
    createdBy: actorId,
    updatedAt: now,
    updatedBy: actorId
  };
}

function collapseName(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

export function validateSpecialtyCreate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const name = collapseName(data.name);
  if (name.length < 2 || name.length > 80) {
    return { ok: false, message: 'La propiedad "name" debe tener entre 2 y 80 caracteres.' };
  }

  return {
    ok: true,
    value: {
      name,
      active: true
    }
  };
}

export function validateSpecialtyPatch(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, message: 'El cuerpo debe ser un objeto JSON.' };
  }

  const allowed = new Set(SPECIALTY_BUSINESS_FIELDS);
  const keys = Object.keys(data).filter((key) => data[key] !== undefined);

  if (keys.length === 0) {
    return { ok: false, message: 'No hay campos para actualizar.' };
  }

  for (const key of keys) {
    if (!allowed.has(key)) {
      return { ok: false, message: `La propiedad "${key}" no puede modificarse.` };
    }
  }

  const result = {};

  if (data.name !== undefined) {
    const name = collapseName(data.name);
    if (name.length < 2 || name.length > 80) {
      return { ok: false, message: 'La propiedad "name" debe tener entre 2 y 80 caracteres.' };
    }
    result.name = name;
  }

  if (data.active !== undefined) {
    if (typeof data.active !== 'boolean') {
      return { ok: false, message: 'La propiedad "active" debe ser booleana.' };
    }
    result.active = data.active;
  }

  return { ok: true, value: result };
}

export function validateSpecialtyReplace(data) {
  const create = validateSpecialtyCreate(data);
  if (!create.ok) {
    return create;
  }

  if (data.active !== undefined && typeof data.active !== 'boolean') {
    return { ok: false, message: 'La propiedad "active" debe ser booleana.' };
  }

  return {
    ok: true,
    value: {
      ...create.value,
      active: data.active !== undefined ? data.active : true
    }
  };
}

export function normalizeStoredSpecialty(specialty) {
  if (!specialty) {
    return null;
  }

  return {
    ...specialty,
    active: specialty.active !== false
  };
}

export function specialtyNameKey(name) {
  return collapseName(name).toLowerCase();
}