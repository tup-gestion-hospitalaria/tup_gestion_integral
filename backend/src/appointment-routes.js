import { requireInstitution } from './middleware/require-institution.js';
import {
  validateAppointmentCreateInput,
  validateAppointmentPatchInput,
  validateTransitionInput
} from './appointment-schema.js';
import { AppointmentService, AppointmentServiceError, createAppointmentService } from './appointment-service.js';

function handleAppointmentServiceError(error, response) {
  if (error instanceof AppointmentServiceError) {
    return response.status(error.status).json({
      message: error.message,
      code: error.code
    });
  }

  throw error;
}

export function registerAppointmentRoutes(app, options) {
  const { appointmentService, allowAuthenticatedUsers } = options;
  const withInstitution = [...allowAuthenticatedUsers, requireInstitution()];

  const listAppointmentsHandler = async (request, response, next) => {
    try {
      const page = await appointmentService.list(request.institutionId, request.query);
      response.json(page);
    } catch (error) {
      try {
        handleAppointmentServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  const getAppointmentHandler = async (request, response, next) => {
    try {
      const appointment = await appointmentService.getById(request.params.id, request.institutionId, {
        includeHistory: true
      });
      if (!appointment) {
        return response.status(404).json({ message: 'Turno no encontrado.' });
      }

      response.json(appointment);
    } catch (error) {
      try {
        handleAppointmentServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  const createAppointmentHandler = async (request, response, next) => {
    try {
      const validation = validateAppointmentCreateInput(request.body);
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const appointment = await appointmentService.create(validation.value, {
        uid: request.user.uid,
        role: request.user.role,
        institutionId: request.institutionId
      });
      response.status(201).json(appointment);
    } catch (error) {
      try {
        handleAppointmentServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  const patchAppointmentHandler = async (request, response, next) => {
    try {
      const validation = validateAppointmentPatchInput(request.body);
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const appointment = await appointmentService.patch(
        request.params.id,
        validation.value,
        {
          uid: request.user.uid,
          role: request.user.role,
          institutionId: request.institutionId
        }
      );
      if (!appointment) {
        return response.status(404).json({ message: 'Turno no encontrado.' });
      }

      response.json(appointment);
    } catch (error) {
      try {
        handleAppointmentServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  const transitionAppointmentHandler = async (request, response, next) => {
    try {
      const validation = validateTransitionInput(request.body);
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const appointment = await appointmentService.transition(
        request.params.id,
        validation.value,
        {
          uid: request.user.uid,
          role: request.user.role,
          institutionId: request.institutionId
        }
      );
      if (!appointment) {
        return response.status(404).json({ message: 'Turno no encontrado.' });
      }

      response.json(appointment);
    } catch (error) {
      try {
        handleAppointmentServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };

  for (const prefix of ['/api/appointments', '/api/v1/appointments']) {
    app.get(prefix, withInstitution, listAppointmentsHandler);
    app.post(prefix, withInstitution, createAppointmentHandler);
    app.get(`${prefix}/:id`, withInstitution, getAppointmentHandler);
    app.patch(`${prefix}/:id`, withInstitution, patchAppointmentHandler);
    app.post(`${prefix}/:id/transitions`, withInstitution, transitionAppointmentHandler);
  }
}

export { createAppointmentService, AppointmentService };