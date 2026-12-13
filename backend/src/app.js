import express from 'express';

import { PatientStore } from './patient-store.js';
import { PatientService, PatientServiceError } from './patient-service.js';
import { FirestorePatientStoreError } from './firestore-patient-store.js';
import { PatientStoreError } from './patient-store.js';
import {
  parseVersionQuery,
  validatePatientInput,
  validateVersionBody
} from './patient-schema.js';
import {
  UserStore,
  validateOwnProfileUpdate,
  validateUserStatusUpdate
} from './user-store.js';
import { isKnownRole, roleIsAllowed } from './user-roles.js';
import { authenticate } from './middleware/authenticate.js';
import { authorizeUser } from './middleware/authorize-user.js';
import {
  createReferralService,
  registerReferralRoutes
} from './referral-routes.js';
import {
  createAppointmentService,
  registerAppointmentRoutes
} from './appointment-routes.js';
import { AppointmentStore } from './appointment-store.js';
import { InstitutionService } from './institution-service.js';
import { InstitutionStore } from './institution-store.js';
import { SpecialtyService } from './specialty-service.js';
import { SpecialtyStore } from './specialty-store.js';
import { ProfessionalService } from './professional-service.js';
import { ProfessionalStore } from './professional-store.js';
import { registerInstitutionRoutes } from './institution-routes.js';
import { CenterService } from './center-service.js';
import { CenterStore } from './center-store.js';
import { registerCenterRoutes } from './center-routes.js';
import { ReferralStore } from './referral-store.js';
import {
  createHealthsitesService,
  HealthsitesError
} from './healthsites-service.js';
import { createCorsMiddleware } from './middleware/cors.js';
import { securityHeaders } from './middleware/security-headers.js';
import { createRateLimiter } from './middleware/rate-limiter.js';
import { requestId } from './middleware/request-id.js';
import { createLogger, requestLogger } from './middleware/logger.js';
import { getDeploymentInstitutionId } from './deployment-institution.js';
import { getDeployMetadata } from './deploy-metadata.js';
import { ClinicalRecordStore } from './clinical-record-store.js';
import { ClinicalAttachmentStore } from './clinical-attachment-store.js';
import { ClinicalRecordService } from './clinical-record-service.js';
import { registerClinicalRecordRoutes } from './clinical-record-routes.js';
import { ClinicalAuditStore } from './clinical-audit-store.js';

export function createApp(store = new PatientStore(), options = {}) {
  const app = express();
  const configuredProxyHops = options.trustProxyHops ?? process.env.TRUST_PROXY_HOPS;
  const parsedProxyHops = Number(configuredProxyHops);
  const trustProxyHops =
    Number.isSafeInteger(parsedProxyHops) && parsedProxyHops > 0
      ? parsedProxyHops
      : process.env.RENDER === 'true' && configuredProxyHops === undefined
        ? 1
        : 0;

  // Render agrega exactamente un proxy delante del servicio. No se confía en
  // X-Forwarded-For fuera de ese entorno ni en una cadena ilimitada de proxies.
  app.set('trust proxy', trustProxyHops);
  const patientService = options.patientService ?? new PatientService(store);
  const userStore = options.userStore ?? new UserStore();
  const referralStore = options.referralStore ?? new ReferralStore();
  const centerStore = options.centerStore ?? new CenterStore();
  const centerService = options.centerService ?? new CenterService(centerStore);
  const institutionStore = options.institutionStore ?? new InstitutionStore();
  const specialtyStore = options.specialtyStore ?? new SpecialtyStore();
  const professionalStore = options.professionalStore ?? new ProfessionalStore();
  const appointmentStore = options.appointmentStore ?? new AppointmentStore();
  const clinicalRecordStore = options.clinicalRecordStore ?? new ClinicalRecordStore();
  const clinicalAttachmentStore = options.clinicalAttachmentStore ?? new ClinicalAttachmentStore();
  const clinicalAuditStore = options.clinicalAuditStore ?? new ClinicalAuditStore();
  const specialtyService = options.specialtyService ?? new SpecialtyService(specialtyStore);
  const professionalService =
    options.professionalService ??
    new ProfessionalService(professionalStore, {
      getInstitutionOpeningHours: async (institutionId) => {
        const institution = await institutionStore.findById(institutionId);
        return institution?.openingHours ?? [];
      },
      resolveSpecialtyIds: async (institutionId, specialtyIds) => {
        if (!Array.isArray(specialtyIds) || specialtyIds.length === 0) {
          return { ok: true, value: [] };
        }

        const resolved = [];
        for (const specialtyId of specialtyIds) {
          const specialty = await specialtyService.getById(specialtyId, institutionId);
          if (!specialty || !specialty.active) {
            return {
              ok: false,
              message: 'Una o más especialidades no son válidas para la institución.',
              code: 'INVALID_SPECIALTY'
            };
          }
          resolved.push(specialtyId);
        }

        return { ok: true, value: resolved };
      },
      resolveLinkedUser: async (institutionId, userId) => {
        const linkedUser = await userStore.findById(userId);
        if (!linkedUser) {
          return { ok: false, message: 'El usuario vinculado no existe.', code: 'INVALID_USER_LINK' };
        }

        if (linkedUser.institutionId && linkedUser.institutionId !== institutionId) {
          return {
            ok: false,
            message: 'El usuario vinculado pertenece a otra institución.',
            code: 'INVALID_USER_LINK'
          };
        }

        return { ok: true, value: linkedUser };
      },
      listAppointmentsForProfessional: async (institutionId, professionalId) =>
        (await appointmentStore.listAll()).filter(
          (appointment) =>
            appointment.institutionId === institutionId &&
            appointment.professionalId === professionalId
        )
    });
  const referralService =
    options.referralService ??
    createReferralService({
      referralStore,
      patientService,
      userStore,
      professionalService,
      centerService
    });
  const institutionService =
    options.institutionService ??
    new InstitutionService(institutionStore, {
      listProfessionalAvailability: async (institutionId) =>
        professionalService.listAvailabilityByInstitution(institutionId),
      onInstitutionCreated: async (institutionId, actorId) => {
        await specialtyService.ensureDefaultSpecialties(institutionId, actorId);
      }
    });
  const appointmentService =
    options.appointmentService ??
    createAppointmentService({
      appointmentStore,
      patientService,
      professionalService,
      specialtyService
    });
  const clinicalAttachmentMaxBytes = Number(options.clinicalAttachmentMaxBytes ?? process.env.CLINICAL_ATTACHMENT_MAX_BYTES ?? 10 * 1024 * 1024);
  const clinicalRecordService = options.clinicalRecordService ?? new ClinicalRecordService({
    recordStore: clinicalRecordStore,
    attachmentStore: clinicalAttachmentStore,
    auditStore: clinicalAuditStore,
    patientService,
    professionalService,
    appointmentStore,
    maxAttachmentBytes: clinicalAttachmentMaxBytes,
    accessConfig: options.clinicalAccessConfig,
    now: options.clinicalNow
  });
  const setCustomUserClaims =
    options.setCustomUserClaims ??
    (async () => {});
  const revokeRefreshTokens =
    options.revokeRefreshTokens ??
    (async () => {});

  const verifyIdToken =
    options.verifyIdToken ??
    (async () => {
      throw new Error('El verificador de tokens no está configurado.');
    });

  const authenticateRequest = authenticate(verifyIdToken);
  const deploymentInstitutionId =
    options.deploymentInstitutionId ?? getDeploymentInstitutionId();

  // Carga o crea automáticamente el perfil en userStore al autenticar
  const attachUserProfile = async (request, _response, next) => {
    try {
      const { uid, email, name, picture, role: claimRole } = request.user;
      let profile = await userStore.findById(uid);

      if (!profile) {
        // En registros nuevos, la cuenta queda con status: 'pending' y active: false
        // Si el token ya contenía un rol previo (ej. inicialización de admin), se respeta
        const isPreApproved = isKnownRole(claimRole);
        profile = await userStore.create(uid, {
          email: email || '',
          displayName: name || '',
          photoUrl: picture || null,
          role: claimRole || null,
          status: isPreApproved ? 'approved' : 'pending',
          active: isPreApproved
        });
      }

      if (deploymentInstitutionId && !profile.institutionId) {
        const deploymentInstitution = await institutionStore.findById(deploymentInstitutionId);
        if (deploymentInstitution && deploymentInstitution.active !== false) {
          profile = await userStore.update(
            uid,
            { institutionId: deploymentInstitutionId },
            uid
          );
        }
      }

      request.user = {
        ...request.user,
        status: profile.status,
        active: profile.active,
        role: claimRole ?? null,
        profileRole: profile.role ?? null,
        institutionId: profile.institutionId ?? null
      };
      request.userProfile = profile;
      next();
    } catch (error) {
      next(error);
    }
  };

  const authenticatedChain = [authenticateRequest, attachUserProfile];
  const allowAuthenticatedUsers = [
    ...authenticatedChain,
    authorizeUser({
      allowedRoles: ['admin', 'administrative', 'professional'],
      requireApproved: true
    })
  ];
  const allowAdmins = [
    ...authenticatedChain,
    authorizeUser({ allowedRoles: ['admin'], requireApproved: true })
  ];
  const allowPatientManagers = [
    ...authenticatedChain,
    authorizeUser({ allowedRoles: ['admin', 'administrative'], requireApproved: true })
  ];
  const healthsitesService =
    options.healthsitesService ?? createHealthsitesService();

  app.disable('x-powered-by');

  const logger =
    options.logger ??
    createLogger({
      silent:
        options.silentLogs ??
        (process.env.NODE_ENV === 'test' && !options.enableTestLogs)
    });

  app.use(securityHeaders());
  app.use(requestId());
  app.use(requestLogger({ logger }));

  const corsMiddleware =
    options.corsMiddleware ??
    createCorsMiddleware({
      allowedOrigins: options.corsAllowedOrigins
    });
  app.use(corsMiddleware);

  const readinessCheck =
    options.readinessCheck ?? (async () => true);
  const deploy = options.deployMetadata ?? getDeployMetadata();

  const sendLiveness = (_request, response) => {
    response.json({ status: 'ok', deploy });
  };

  // Antes del rate limiter (GI-14): liveness + readiness sin consumir cuota.
  app.get('/live', sendLiveness);
  app.get('/health', sendLiveness);
  app.get('/ready', async (_request, response) => {
    try {
      const ready = await readinessCheck();
      if (ready) {
        response.json({ status: 'ok', deploy });
        return;
      }
      response.status(503).json({ status: 'unavailable', deploy });
    } catch {
      response.status(503).json({ status: 'unavailable', deploy });
    }
  });

  if (options.rateLimiter !== false) {
    const rateLimiter =
      typeof options.rateLimiter === 'function'
        ? options.rateLimiter
        : createRateLimiter(options.rateLimitOptions);
    app.use(rateLimiter);
  }

  app.use((request, response, next) => {
    const clinicalRecordJson = /\/api\/v1\/patients\/[^/]+\/clinical-records(?:\/[^/]+)?$/.test(
      request.path
    );
    const limit = options.bodyLimit ?? (clinicalRecordJson ? '64kb' : '8kb');
    return express.json({ limit })(request, response, next);
  });

  // Rutas de Usuario (GI-04 / Contrato v1)
  // Perfil propio (accesible incluso si está pending para ver el estado de su cuenta)
  const getMeHandler = (request, response) => {
    response.json(request.userProfile);
  };
  app.get('/api/v1/users/me', authenticatedChain, getMeHandler);
  app.get('/api/users/me', authenticatedChain, getMeHandler);

  // Modificar perfil propio (nombre o foto)
  const patchMeHandler = async (request, response) => {
    const validationError = validateOwnProfileUpdate(request.body);
    if (validationError) {
      return response.status(400).json({ message: validationError });
    }
    const { displayName, photoUrl } = request.body || {};
    const changes = {};
    if (displayName !== undefined) changes.displayName = String(displayName).trim();
    if (photoUrl !== undefined) changes.photoUrl = photoUrl;

    const updated = await userStore.update(request.user.uid, changes, request.user.uid);
    response.json(updated);
  };
  app.patch('/api/v1/users/me', authenticatedChain, patchMeHandler);
  app.patch('/api/users/me', authenticatedChain, patchMeHandler);

  // Listar usuarios (solo administradores)
  const listUsersHandler = async (_request, response) => {
    const users = await userStore.findAll();
    response.json(users);
  };
  app.get('/api/v1/users', allowAdmins, listUsersHandler);
  app.get('/api/users', allowAdmins, listUsersHandler);

  // Obtener un usuario por UID (solo administradores)
  const getUserByIdHandler = async (request, response) => {
    const user = await userStore.findById(request.params.uid);
    if (!user) {
      return response.status(404).json({ message: 'Usuario no encontrado.' });
    }
    response.json(user);
  };
  app.get('/api/v1/users/:uid', allowAdmins, getUserByIdHandler);
  app.get('/api/users/:uid', allowAdmins, getUserByIdHandler);

  // Modificar estado y/o rol de un usuario (aprobar, rechazar, deshabilitar, rol)
  const updateUserStatusHandler = async (request, response) => {
    const validationError = validateUserStatusUpdate(request.body);
    if (validationError) {
      return response.status(400).json({ message: validationError });
    }

    const { status, role, institutionId } = request.body;
    const targetUid = request.params.uid;

    const targetUser = await userStore.findById(targetUid);
    if (!targetUser) {
      return response.status(404).json({ message: 'Usuario no encontrado.' });
    }

    if (targetUid === request.user.uid) {
      return response.status(409).json({
        code: 'SELF_ADMIN_MUTATION_FORBIDDEN',
        message: 'No podés cambiar el rol o estado de tu propia cuenta administrativa.'
      });
    }

    const nextStatus = status ?? targetUser.status;
    const nextRole = role ?? targetUser.role;
    if (nextStatus === 'approved' && !nextRole) {
      return response.status(400).json({
        code: 'ROLE_REQUIRED_FOR_APPROVAL',
        message: 'Una cuenta aprobada debe tener un rol asignado.'
      });
    }

    const removesActiveAdmin =
      targetUser.role === 'admin' &&
      targetUser.status === 'approved' &&
      targetUser.active !== false &&
      (nextRole !== 'admin' || nextStatus !== 'approved');
    if (removesActiveAdmin) {
      const users = await userStore.findAll();
      const activeAdmins = users.filter(
        (user) =>
          user.role === 'admin' &&
          user.status === 'approved' &&
          user.active !== false
      );
      if (activeAdmins.length <= 1) {
        return response.status(409).json({
          code: 'LAST_ADMIN_PROTECTED',
          message: 'No se puede deshabilitar o quitar el rol al último administrador activo.'
        });
      }
    }

    const changes = {};
    if (status !== undefined) changes.status = status;
    if (role !== undefined) changes.role = role;

    if (institutionId !== undefined) {
      const adminInstitutionId = request.userProfile?.institutionId ?? null;
      if (!adminInstitutionId) {
        return response.status(403).json({
          message: 'Tu cuenta no pertenece a una institución.'
        });
      }

      if (typeof institutionId !== 'string' || institutionId !== adminInstitutionId) {
        return response.status(403).json({
          message: 'Solo podés asignar usuarios a tu propia institución.'
        });
      }

      if (targetUser.institutionId) {
        return response.status(409).json({
          message: 'El usuario ya pertenece a una institución.'
        });
      }

      changes.institutionId = institutionId;
    }

    // Si se asigna un rol en Firebase Auth
    if (role !== undefined) {
      await setCustomUserClaims(targetUid, { role });
    }

    // Si se deshabilita, se rechaza o cambia el rol, revocar tokens
    if (status === 'disabled' || status === 'rejected' || role !== undefined) {
      await revokeRefreshTokens(targetUid);
    }

    const updated = await userStore.update(targetUid, changes, request.user.uid);
    response.json(updated);
  };

  app.patch('/api/v1/users/:uid/status', allowAdmins, updateUserStatusHandler);
  app.patch('/api/users/:uid/status', allowAdmins, updateUserStatusHandler);
  app.patch('/api/v1/users/:uid/role', allowAdmins, updateUserStatusHandler);
  app.patch('/api/users/:uid/role', allowAdmins, updateUserStatusHandler);

  const handlePatientServiceError = (error, response) => {
    if (error instanceof PatientServiceError) {
      return response.status(error.status).json({
        message: error.message,
        code: error.code
      });
    }

    if (error instanceof PatientStoreError || error instanceof FirestorePatientStoreError) {
      const status = error.code === 'DUPLICATE_DOCUMENT' ? 409 : 400;
      return response.status(status).json({
        message: error.message,
        code: error.code ?? 'INVALID_PATIENT'
      });
    }

    if (error instanceof Error && error.message.startsWith('La propiedad')) {
      return response.status(400).json({ message: error.message });
    }

    throw error;
  };

  // Rutas de Pacientes
  const getPatientsHandler = async (request, response, next) => {
    try {
      const includeDeletedRequested = request.query.includeDeleted === 'true';
      if (
        includeDeletedRequested &&
        !roleIsAllowed(request.user.role, ['admin', 'administrative'])
      ) {
        return response.status(403).json({
          message: 'Solo un administrador puede incluir pacientes dados de baja.'
        });
      }

      response.json(await patientService.list(request.query));
    } catch (error) {
      try {
        handlePatientServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  app.get('/api/patients', allowAuthenticatedUsers, getPatientsHandler);
  app.get('/api/v1/patients', allowAuthenticatedUsers, getPatientsHandler);

  const getHealthsitesHandler = async (_request, response) => {
    const healthsites = await healthsitesService.getHealthsites();
    response.json(healthsites);
  };
  app.get('/api/healthsites', allowAuthenticatedUsers, getHealthsitesHandler);
  app.get('/api/v1/healthsites', allowAuthenticatedUsers, getHealthsitesHandler);

  const getPatientByIdHandler = async (request, response) => {
    const includeDeleted =
      request.query.includeDeleted === 'true' &&
      roleIsAllowed(request.user.role, ['admin', 'administrative']);
    const patient = await patientService.getById(request.params.id, {
      includeDeleted
    });

    if (!patient) {
      return response.status(404).json({ message: 'Paciente no encontrado.' });
    }

    response.json(patient);
  };
  app.get('/api/patients/:id', allowAuthenticatedUsers, getPatientByIdHandler);
  app.get('/api/v1/patients/:id', allowAuthenticatedUsers, getPatientByIdHandler);

  const createPatientHandler = async (request, response, next) => {
    try {
      const validation = validatePatientInput(request.body, 'create');
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const patient = await patientService.create(
        validation.value,
        request.user.uid
      );
      response.status(201).json(patient);
    } catch (error) {
      try {
        handlePatientServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  app.post('/api/patients', allowPatientManagers, createPatientHandler);
  app.post('/api/v1/patients', allowPatientManagers, createPatientHandler);

  const replacePatientHandler = async (request, response, next) => {
    try {
      const validation = validatePatientInput(request.body, 'replace');
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const patient = await patientService.replace(
        request.params.id,
        validation.value,
        request.user.uid
      );
      if (!patient) {
        return response.status(404).json({ message: 'Paciente no encontrado.' });
      }

      response.json(patient);
    } catch (error) {
      try {
        handlePatientServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  app.put('/api/patients/:id', allowPatientManagers, replacePatientHandler);
  app.put('/api/v1/patients/:id', allowPatientManagers, replacePatientHandler);

  const patchPatientHandler = async (request, response, next) => {
    try {
      const validation = validatePatientInput(request.body, 'patch');
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const patient = await patientService.patch(
        request.params.id,
        validation.value,
        request.user.uid
      );
      if (!patient) {
        return response.status(404).json({ message: 'Paciente no encontrado.' });
      }

      response.json(patient);
    } catch (error) {
      try {
        handlePatientServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  app.patch('/api/patients/:id', allowPatientManagers, patchPatientHandler);
  app.patch('/api/v1/patients/:id', allowPatientManagers, patchPatientHandler);

  const deletePatientHandler = async (request, response, next) => {
    try {
      const versionResult = parseVersionQuery(request.query.version);
      if (!versionResult.ok) {
        return response.status(400).json({ message: versionResult.message });
      }

      const deleted = await patientService.softDelete(
        request.params.id,
        versionResult.version,
        request.user.uid
      );
      if (!deleted) {
        return response.status(404).json({ message: 'Paciente no encontrado.' });
      }

      response.sendStatus(204);
    } catch (error) {
      try {
        handlePatientServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  app.delete('/api/patients/:id', allowPatientManagers, deletePatientHandler);
  app.delete('/api/v1/patients/:id', allowPatientManagers, deletePatientHandler);

  const restorePatientHandler = async (request, response, next) => {
    try {
      const validation = validateVersionBody(request.body);
      if (!validation.ok) {
        return response.status(400).json({ message: validation.message });
      }

      const patient = await patientService.restore(
        request.params.id,
        validation.version,
        request.user.uid
      );
      if (!patient) {
        return response.status(404).json({ message: 'Paciente no encontrado.' });
      }

      response.json(patient);
    } catch (error) {
      try {
        handlePatientServiceError(error, response);
      } catch (unhandled) {
        next(unhandled);
      }
    }
  };
  app.post('/api/patients/:id/restore', allowPatientManagers, restorePatientHandler);
  app.post('/api/v1/patients/:id/restore', allowPatientManagers, restorePatientHandler);

  registerReferralRoutes(app, {
    referralService,
    allowAuthenticatedUsers
  });

  registerInstitutionRoutes(app, {
    institutionService,
    specialtyService,
    professionalService,
    deploymentInstitutionId,
    allowAuthenticatedUsers,
    allowAdmins
  });

  registerCenterRoutes(app, {
    centerService,
    allowAuthenticatedUsers,
    allowAdmins
  });

  registerAppointmentRoutes(app, {
    appointmentService,
    allowAuthenticatedUsers
  });

  registerClinicalRecordRoutes(app, {
    clinicalRecordService,
    authenticatedUsers: authenticatedChain,
    maxAttachmentBytes: clinicalAttachmentMaxBytes
  });

  app.use((_request, response) => {
    response.status(404).json({ message: 'Ruta no encontrada.' });
  });

  app.use((error, request, response, _next) => {
    if (error instanceof HealthsitesError) {
      return response.status(error.statusCode).json({
        code: error.code,
        message: error.message
      });
    }

    if (error?.type === 'entity.too.large') {
      return response.status(413).json({
        message: 'El cuerpo de la solicitud es demasiado grande.'
      });
    }

    if (error instanceof SyntaxError && 'body' in error) {
      return response.status(400).json({ message: 'JSON inválido.' });
    }

    logger.error('INTERNAL_SERVER_ERROR', {
      requestId: request?.id,
      error: error?.message,
      stack: error?.stack
    });
    response.status(500).json({ message: 'Error interno del servidor.' });
  });

  return app;
}
