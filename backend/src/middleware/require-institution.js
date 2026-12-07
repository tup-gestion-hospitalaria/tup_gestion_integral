export function requireInstitution({ allowMissingForInstitutionCreate = false } = {}) {
  return function requireInstitutionMiddleware(request, response, next) {
    const institutionId = request.userProfile?.institutionId ?? null;

    if (!institutionId) {
      if (allowMissingForInstitutionCreate) {
        return next();
      }

      return response.status(403).json({
        code: 'NO_INSTITUTION',
        message: 'Tu cuenta no pertenece a una institución.'
      });
    }

    request.institutionId = institutionId;
    next();
  };
}