import { CenterServiceError } from './center-service.js';
import { requireInstitution } from './middleware/require-institution.js';

function registerOnApp(app, method, paths, handlers, handler) {
  for (const path of paths) {
    app[method](path, ...handlers, handler);
  }
}

function handleCenterError(error, response) {
  if (error instanceof CenterServiceError) {
    return response.status(error.status).json({
      message: error.message,
      code: error.code
    });
  }
  throw error;
}

export function registerCenterRoutes(app, options) {
  const {
    centerService,
    allowAuthenticatedUsers,
    allowAdmins
  } = options;
  const withInstitution = [...allowAuthenticatedUsers, requireInstitution()];
  const adminWithInstitution = [...allowAdmins, requireInstitution()];

  const listHandler = async (request, response, next) => {
    try {
      response.json(await centerService.list(request.institutionId, request.query));
    } catch (error) {
      try {
        handleCenterError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  registerOnApp(
    app,
    'get',
    ['/api/v1/centers', '/api/centers'],
    withInstitution,
    listHandler
  );

  const createHandler = async (request, response, next) => {
    try {
      const center = await centerService.create(
        request.institutionId,
        request.body,
        request.user.uid
      );
      response.status(201).json(center);
    } catch (error) {
      try {
        handleCenterError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  registerOnApp(
    app,
    'post',
    ['/api/v1/centers', '/api/centers'],
    adminWithInstitution,
    createHandler
  );

  const getHandler = async (request, response, next) => {
    try {
      const center = await centerService.getById(request.params.id, request.institutionId);
      if (!center) {
        return response.status(404).json({ message: 'Centro no encontrado.' });
      }
      response.json(center);
    } catch (error) {
      try {
        handleCenterError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  registerOnApp(
    app,
    'get',
    ['/api/v1/centers/:id', '/api/centers/:id'],
    withInstitution,
    getHandler
  );

  const patchHandler = async (request, response, next) => {
    try {
      const center = await centerService.patch(
        request.params.id,
        request.institutionId,
        request.body,
        request.user.uid
      );
      if (!center) {
        return response.status(404).json({ message: 'Centro no encontrado.' });
      }
      response.json(center);
    } catch (error) {
      try {
        handleCenterError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  registerOnApp(
    app,
    'patch',
    ['/api/v1/centers/:id', '/api/centers/:id'],
    adminWithInstitution,
    patchHandler
  );

  const deleteHandler = async (request, response, next) => {
    try {
      const center = await centerService.deactivate(
        request.params.id,
        request.institutionId,
        request.user.uid
      );
      if (!center) {
        return response.status(404).json({ message: 'Centro no encontrado.' });
      }
      response.json(center);
    } catch (error) {
      try {
        handleCenterError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  registerOnApp(
    app,
    'delete',
    ['/api/v1/centers/:id', '/api/centers/:id'],
    adminWithInstitution,
    deleteHandler
  );
}
