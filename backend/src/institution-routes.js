import { InstitutionServiceError } from './institution-service.js';
import { SpecialtyServiceError } from './specialty-service.js';
import { ProfessionalServiceError } from './professional-service.js';
import { requireInstitution } from './middleware/require-institution.js';

function registerOnApp(app, method, paths, handlers, handler) {
  for (const path of paths) {
    app[method](path, ...handlers, handler);
  }
}

function handleInstitutionError(error, response) {
  if (error instanceof InstitutionServiceError) {
    return response.status(error.status).json({ message: error.message, code: error.code });
  }
  throw error;
}

function handleSpecialtyError(error, response) {
  if (error instanceof SpecialtyServiceError) {
    return response.status(error.status).json({ message: error.message, code: error.code });
  }
  throw error;
}

function handleProfessionalError(error, response) {
  if (error instanceof ProfessionalServiceError) {
    return response.status(error.status).json({ message: error.message, code: error.code });
  }
  throw error;
}

function institutionIdForRequest(request, deploymentInstitutionId) {
  const institutionId = request.userProfile?.institutionId ?? null;
  if (!institutionId) {
    return { status: 404, message: 'Tu cuenta no pertenece a una institución.' };
  }
  if (deploymentInstitutionId && institutionId !== deploymentInstitutionId) {
    return { status: 403, message: 'Tu cuenta pertenece a otra institución.' };
  }
  return { institutionId };
}

export function registerInstitutionRoutes(app, options) {
  const {
    institutionService,
    specialtyService,
    professionalService,
    deploymentInstitutionId,
    allowAuthenticatedUsers,
    allowAdmins
  } = options;

  const withInstitution = [...allowAuthenticatedUsers, requireInstitution()];
  const adminWithInstitution = [...allowAdmins, requireInstitution()];

  const getInstitutionMeHandler = async (request, response) => {
    const context = institutionIdForRequest(request, deploymentInstitutionId);
    if (!context.institutionId) {
      return response.status(context.status).json({ message: context.message });
    }

    const institution = await institutionService.getById(context.institutionId);
    if (!institution) {
      return response.status(404).json({ message: 'Institución no encontrada.' });
    }

    response.json(institution);
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/institutions/me', '/api/institutions/me'],
    allowAuthenticatedUsers,
    getInstitutionMeHandler
  );

  const patchInstitutionMeHandler = async (request, response, next) => {
    try {
      const context = institutionIdForRequest(request, deploymentInstitutionId);
      if (!context.institutionId) {
        return response.status(context.status).json({ message: context.message });
      }

      const updated = await institutionService.patch(
        context.institutionId,
        request.body,
        request.user.uid
      );
      if (!updated) {
        return response.status(404).json({ message: 'Institución no encontrada.' });
      }

      response.json(updated);
    } catch (error) {
      try {
        handleInstitutionError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'patch',
    ['/api/v1/institutions/me', '/api/institutions/me'],
    adminWithInstitution,
    patchInstitutionMeHandler
  );

  const listSpecialtiesHandler = async (request, response, next) => {
    try {
      let active;
      if (request.query.active !== undefined) {
        if (request.query.active !== 'true' && request.query.active !== 'false') {
          return response.status(400).json({ message: 'El parámetro "active" debe ser "true" o "false".' });
        }
        active = request.query.active === 'true';
      }

      const specialties = await specialtyService.listByInstitution(request.institutionId, {
        active
      });
      response.json(specialties);
    } catch (error) {
      try {
        handleSpecialtyError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/specialties', '/api/specialties'],
    withInstitution,
    listSpecialtiesHandler
  );

  const createSpecialtyHandler = async (request, response, next) => {
    try {
      const specialty = await specialtyService.create(
        request.institutionId,
        request.body,
        request.user.uid
      );
      response.status(201).json(specialty);
    } catch (error) {
      try {
        handleSpecialtyError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'post',
    ['/api/v1/specialties', '/api/specialties'],
    adminWithInstitution,
    createSpecialtyHandler
  );

  const getSpecialtyHandler = async (request, response, next) => {
    try {
      const specialty = await specialtyService.getById(request.params.id, request.institutionId);
      if (!specialty) {
        return response.status(404).json({ message: 'Especialidad no encontrada.' });
      }
      response.json(specialty);
    } catch (error) {
      try {
        handleSpecialtyError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/specialties/:id', '/api/specialties/:id'],
    withInstitution,
    getSpecialtyHandler
  );

  const replaceSpecialtyHandler = async (request, response, next) => {
    try {
      const specialty = await specialtyService.replace(
        request.params.id,
        request.institutionId,
        request.body,
        request.user.uid
      );
      if (!specialty) {
        return response.status(404).json({ message: 'Especialidad no encontrada.' });
      }
      response.json(specialty);
    } catch (error) {
      try {
        handleSpecialtyError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'put',
    ['/api/v1/specialties/:id', '/api/specialties/:id'],
    adminWithInstitution,
    replaceSpecialtyHandler
  );

  const patchSpecialtyHandler = async (request, response, next) => {
    try {
      const specialty = await specialtyService.patch(
        request.params.id,
        request.institutionId,
        request.body,
        request.user.uid
      );
      if (!specialty) {
        return response.status(404).json({ message: 'Especialidad no encontrada.' });
      }
      response.json(specialty);
    } catch (error) {
      try {
        handleSpecialtyError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'patch',
    ['/api/v1/specialties/:id', '/api/specialties/:id'],
    adminWithInstitution,
    patchSpecialtyHandler
  );

  const deleteSpecialtyHandler = async (request, response, next) => {
    try {
      const specialty = await specialtyService.deactivate(
        request.params.id,
        request.institutionId,
        request.user.uid
      );
      if (!specialty) {
        return response.status(404).json({ message: 'Especialidad no encontrada.' });
      }
      response.json(specialty);
    } catch (error) {
      try {
        handleSpecialtyError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'delete',
    ['/api/v1/specialties/:id', '/api/specialties/:id'],
    adminWithInstitution,
    deleteSpecialtyHandler
  );

  const listProfessionalsHandler = async (request, response, next) => {
    try {
      const page = await professionalService.list(request.institutionId, request.query);
      response.json(page);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/professionals', '/api/professionals'],
    withInstitution,
    listProfessionalsHandler
  );

  const createProfessionalHandler = async (request, response, next) => {
    try {
      const professional = await professionalService.create(
        request.institutionId,
        request.body,
        request.user.uid
      );
      response.status(201).json(professional);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'post',
    ['/api/v1/professionals', '/api/professionals'],
    adminWithInstitution,
    createProfessionalHandler
  );

  const checkProfessionalIdentityHandler = async (request, response, next) => {
    try {
      const result = await professionalService.checkIdentity(
        request.institutionId,
        request.query
      );
      response.json(result);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/professionals/check-identity', '/api/professionals/check-identity'],
    adminWithInstitution,
    checkProfessionalIdentityHandler
  );

  const getProfessionalHandler = async (request, response, next) => {
    try {
      const professional = await professionalService.getById(
        request.params.id,
        request.institutionId
      );
      if (!professional) {
        return response.status(404).json({ message: 'Profesional no encontrado.' });
      }
      response.json(professional);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'get',
    ['/api/v1/professionals/:id', '/api/professionals/:id'],
    withInstitution,
    getProfessionalHandler
  );

  const replaceProfessionalHandler = async (request, response, next) => {
    try {
      const professional = await professionalService.replace(
        request.params.id,
        request.institutionId,
        request.body,
        request.user.uid
      );
      if (!professional) {
        return response.status(404).json({ message: 'Profesional no encontrado.' });
      }
      response.json(professional);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'put',
    ['/api/v1/professionals/:id', '/api/professionals/:id'],
    adminWithInstitution,
    replaceProfessionalHandler
  );

  const patchProfessionalHandler = async (request, response, next) => {
    try {
      const professional = await professionalService.patch(
        request.params.id,
        request.institutionId,
        request.body,
        request.user.uid
      );
      if (!professional) {
        return response.status(404).json({ message: 'Profesional no encontrado.' });
      }
      response.json(professional);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'patch',
    ['/api/v1/professionals/:id', '/api/professionals/:id'],
    adminWithInstitution,
    patchProfessionalHandler
  );

  const deleteProfessionalHandler = async (request, response, next) => {
    try {
      const professional = await professionalService.deactivate(
        request.params.id,
        request.institutionId,
        request.user.uid
      );
      if (!professional) {
        return response.status(404).json({ message: 'Profesional no encontrado.' });
      }
      response.json(professional);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'delete',
    ['/api/v1/professionals/:id', '/api/professionals/:id'],
    adminWithInstitution,
    deleteProfessionalHandler
  );

  const putAvailabilityHandler = async (request, response, next) => {
    try {
      const professional = await professionalService.setAvailability(
        request.params.id,
        request.institutionId,
        request.body,
        request.user.uid
      );
      if (!professional) {
        return response.status(404).json({ message: 'Profesional no encontrado.' });
      }
      response.json(professional);
    } catch (error) {
      try {
        handleProfessionalError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  registerOnApp(
    app,
    'put',
    [
      '/api/v1/professionals/:id/availability',
      '/api/professionals/:id/availability'
    ],
    adminWithInstitution,
    putAvailabilityHandler
  );
}