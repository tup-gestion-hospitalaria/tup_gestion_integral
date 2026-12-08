import { InstitutionServiceError } from './institution-service.js';

function registerOnApp(app, method, paths, handlers, handler) {
  for (const path of paths) app[method](path, ...handlers, handler);
}

function institutionIdForRequest(request, deploymentInstitutionId) {
  const institutionId = request.userProfile?.institutionId ?? null;
  if (!institutionId) return { status: 404, message: 'Tu cuenta no pertenece a una institución.' };
  if (deploymentInstitutionId && institutionId !== deploymentInstitutionId) {
    return { status: 403, message: 'Tu cuenta pertenece a otra institución.' };
  }
  return { institutionId };
}

export function registerInstitutionRoutes(app, options) {
  const {
    institutionService,
    deploymentInstitutionId,
    allowAuthenticatedUsers,
    allowAdmins
  } = options;

  const getHandler = async (request, response, next) => {
    try {
      const context = institutionIdForRequest(request, deploymentInstitutionId);
      if (!context.institutionId) return response.status(context.status).json({ message: context.message });
      const institution = await institutionService.getById(context.institutionId);
      if (!institution) return response.status(404).json({ message: 'Institución no encontrada.' });
      return response.json(institution);
    } catch (error) {
      return next(error);
    }
  };

  const patchHandler = async (request, response, next) => {
    try {
      const context = institutionIdForRequest(request, deploymentInstitutionId);
      if (!context.institutionId) return response.status(context.status).json({ message: context.message });
      const updated = await institutionService.patch(
        context.institutionId,
        request.body,
        request.user.uid
      );
      if (!updated) return response.status(404).json({ message: 'Institución no encontrada.' });
      return response.json(updated);
    } catch (error) {
      if (error instanceof InstitutionServiceError) {
        return response.status(error.status).json({ message: error.message, code: error.code });
      }
      return next(error);
    }
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/institutions/me', '/api/institutions/me'],
    allowAuthenticatedUsers,
    getHandler
  );
  registerOnApp(
    app,
    'patch',
    ['/api/v1/institutions/me', '/api/institutions/me'],
    allowAdmins,
    patchHandler
  );
}
