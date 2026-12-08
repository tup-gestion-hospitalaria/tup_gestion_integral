export const CANONICAL_ROLES = ['admin', 'administrative', 'professional'];
export const LEGACY_ROLES = ['user'];
export const ALLOWED_ROLES = [...CANONICAL_ROLES, ...LEGACY_ROLES];
export const ASSIGNABLE_ROLES = CANONICAL_ROLES;

export function isKnownRole(role) {
  return ALLOWED_ROLES.includes(role);
}

export function effectiveRole(role) {
  return role === 'user' ? 'professional' : role;
}

export function roleIsAllowed(role, allowedRoles) {
  return allowedRoles.includes(effectiveRole(role));
}

export function rolesAreConsistent(claimRole, storedRole) {
  return claimRole === storedRole;
}
