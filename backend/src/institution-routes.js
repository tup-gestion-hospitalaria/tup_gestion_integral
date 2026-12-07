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

export function registerInstitutionRoutes(app, options) {
  const {
    institutionService,
    specialtyService,
    professionalService,
    userStore,
    allowAuthenticatedUsers,
    allowAdmins
  } = options;

  const withInstitution = [...allowAuthenticatedUsers, requireInstitution()];
  const adminWithInstitution = [...allowAdmins, requireInstitution()];

  const createInstitutionHandler = async (request, response, next) => {
    try {
      if (request.user.role !== 'admin') {
        return response.status(403).json({
          message: 'No tenés permisos para realizar esta operación.'
        });
      }

      if (request.userProfile.institutionId) {
        return response.status(409).json({
          message: 'Tu cuenta ya pertenece a una institución.'
        });
      }

      const institution = await institutionService.create(request.body, request.user.uid);
      await userStore.update(
        request.user.uid,
        { institutionId: institution.id },
        request.user.uid
      );
      response.status(201).json(institution);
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
    'post',
    ['/api/v1/institutions', '/api/institutions'],
    allowAdmins,
    createInstitutionHandler
  );

  const getInstitutionMeHandler = async (request, response) => {
    if (!request.userProfile.institutionId) {
      return response.status(404).json({ message: 'Tu cuenta no pertenece a una institución.' });
    }

    const institution = await institutionService.getById(request.userProfile.institutionId);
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
      const institutionId = request.userProfile.institutionId;
      if (!institutionId) {
        return response.status(404).json({ message: 'Tu cuenta no pertenece a una institución.' });
      }

      const updated = await institutionService.patch(institutionId, request.body, request.user.uid);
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