import { ASSIGNABLE_ROLES } from './user-roles.js';

export const USER_FIELDS = [
  'email',
  'displayName',
  'photoUrl',
  'role',
  'status',
  'active',
  'institutionId',
  'createdAt',
  'createdBy',
  'updatedAt',
  'updatedBy'
];

export const ALLOWED_STATUSES = ['pending', 'approved', 'rejected', 'disabled'];
export { ALLOWED_ROLES, ASSIGNABLE_ROLES } from './user-roles.js';

export class UserStore {
  constructor(initialUsers = []) {
    this.users = structuredClone(initialUsers);
  }

  findAll() {
    return structuredClone(this.users);
  }

  findById(uid) {
    const user = this.users.find((item) => item.uid === uid);
    return user ? structuredClone(user) : null;
  }

  findByEmail(email) {
    const user = this.users.find(
      (item) => item.email?.toLowerCase() === email?.toLowerCase()
    );
    return user ? structuredClone(user) : null;
  }

  create(uid, data) {
    const existing = this.findById(uid);
    if (existing) {
      return structuredClone(existing);
    }

    const now = new Date().toISOString();
    const user = {
      uid,
      email: data.email ?? '',
      displayName: data.displayName ?? '',
      photoUrl: data.photoUrl ?? null,
      role: data.role ?? null,
      status: data.status ?? 'pending',
      active: data.active ?? false,
      institutionId: data.institutionId ?? null,
      createdAt: data.createdAt ?? now,
      createdBy: data.createdBy ?? uid,
      updatedAt: data.updatedAt ?? now,
      updatedBy: data.updatedBy ?? uid
    };

    this.users.push(user);
    return structuredClone(user);
  }

  update(uid, changes, updatedBy = uid) {
    const index = this.users.findIndex((item) => item.uid === uid);
    if (index === -1) {
      return null;
    }

    const now = new Date().toISOString();
    const current = this.users[index];
    const updated = {
      ...current,
      ...changes,
      uid,
      updatedAt: now,
      updatedBy
    };

    if (changes.status !== undefined && changes.active === undefined) {
      updated.active = changes.status === 'approved';
    }

    this.users[index] = updated;
    return structuredClone(updated);
  }

  delete(uid) {
    const index = this.users.findIndex((item) => item.uid === uid);
    if (index === -1) {
      return false;
    }

    this.users.splice(index, 1);
    return true;
  }
}

export function validateUserStatusUpdate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return 'El cuerpo debe ser un objeto JSON.';
  }

  const { status, role, institutionId } = data;

  if (status === undefined && role === undefined && institutionId === undefined) {
    return 'Debe proporcionar al menos status, role o institutionId a actualizar.';
  }

  if (institutionId !== undefined && institutionId !== null && typeof institutionId !== 'string') {
    return 'La propiedad "institutionId" debe ser texto o null.';
  }

  if (status !== undefined && !ALLOWED_STATUSES.includes(status)) {
    return `Estado no válido. Valores permitidos: ${ALLOWED_STATUSES.join(', ')}.`;
  }

  if (role !== undefined && !ASSIGNABLE_ROLES.includes(role)) {
    return `Rol no válido. Valores permitidos: ${ASSIGNABLE_ROLES.join(', ')}.`;
  }

  return null;
}

export function validateOwnProfileUpdate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return 'El cuerpo debe ser un objeto JSON.';
  }

  const allowedFields = ['displayName', 'photoUrl'];
  const fields = Object.keys(data);
  if (fields.length === 0 || fields.some((field) => !allowedFields.includes(field))) {
    return 'Solo se pueden actualizar displayName y photoUrl.';
  }

  if (data.displayName !== undefined) {
    if (typeof data.displayName !== 'string') {
      return 'displayName debe ser un texto.';
    }
    const name = data.displayName.trim();
    if (name.length < 2 || name.length > 120) {
      return 'displayName debe tener entre 2 y 120 caracteres.';
    }
  }

  if (data.photoUrl !== undefined && data.photoUrl !== null) {
    if (typeof data.photoUrl !== 'string' || data.photoUrl.length > 2048) {
      return 'photoUrl debe ser null o una URL http/https válida.';
    }
    try {
      const url = new URL(data.photoUrl);
      if (!['http:', 'https:'].includes(url.protocol)) {
        return 'photoUrl debe ser null o una URL http/https válida.';
      }
    } catch {
      return 'photoUrl debe ser null o una URL http/https válida.';
    }
  }

  return null;
}
