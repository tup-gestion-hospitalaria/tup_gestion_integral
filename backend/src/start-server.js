import { getAppEnv } from './app-env.js';
import { createApp } from './app.js';
import { auth, bucket, db } from './firebase.js';
import { SpecialtyService } from './specialty-service.js';
import { FirestorePatientStore } from './firestore-patient-store.js';
import { FirestoreReferralStore } from './firestore-referral-store.js';
import { FirestoreUserStore } from './firestore-user-store.js';
import { FirestoreInstitutionStore } from './firestore-institution-store.js';
import { FirestoreSpecialtyStore } from './firestore-specialty-store.js';
import { FirestoreProfessionalStore } from './firestore-professional-store.js';
import { FirestoreCenterStore } from './firestore-center-store.js';
import { FirestoreAppointmentStore } from './firestore-appointment-store.js';
import { FirestoreClinicalRecordStore } from './firestore-clinical-record-store.js';
import { FirestoreClinicalAuditStore } from './firestore-clinical-audit-store.js';
import { createClinicalAttachmentStore } from './clinical-attachment-store-factory.js';

export async function backfillDefaultSpecialties(institutionStore, specialtyService) {
  const institutions = await institutionStore.listAll();
  for (const institution of institutions) {
    await specialtyService.ensureDefaultSpecialties(institution.id, 'system');
  }
}

export async function startServer(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? 3000);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const store = options.store ?? new FirestorePatientStore(db);
  const referralStore = options.referralStore ?? new FirestoreReferralStore(db);
  const userStore = options.userStore ?? new FirestoreUserStore(db);
  const institutionStore = options.institutionStore ?? new FirestoreInstitutionStore(db);
  const specialtyStore = options.specialtyStore ?? new FirestoreSpecialtyStore(db);
  const professionalStore = options.professionalStore ?? new FirestoreProfessionalStore(db);
  const centerStore = options.centerStore ?? new FirestoreCenterStore(db);
  const appointmentStore = options.appointmentStore ?? new FirestoreAppointmentStore(db);
  const clinicalRecordStore = options.clinicalRecordStore ?? new FirestoreClinicalRecordStore(db);
  const clinicalAuditStore = options.clinicalAuditStore ?? new FirestoreClinicalAuditStore(db);
  const clinicalAttachmentStore = options.clinicalAttachmentStore ?? createClinicalAttachmentStore({
    environment: process.env,
    firebaseBucket: bucket
  });
  const specialtyService = options.specialtyService ?? new SpecialtyService(specialtyStore);

  if (options.runDefaultSpecialtyBackfill !== false) {
    await backfillDefaultSpecialties(institutionStore, specialtyService);
  }
  const verifyIdToken =
    options.verifyIdToken ?? ((token) => auth.verifyIdToken(token, true));
  const setCustomUserClaims =
    options.setCustomUserClaims ??
    ((uid, claims) => auth.setCustomUserClaims(uid, claims));
  const revokeRefreshTokens =
    options.revokeRefreshTokens ?? ((uid) => auth.revokeRefreshTokens(uid));
  const readinessCheck =
    options.readinessCheck ??
    (async () => {
      const timeoutMs = 3000;
      const probe = db.collection('users').limit(1).get();
      const timeout = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('readiness timeout')), timeoutMs);
      });
      try {
        await Promise.race([probe, timeout]);
        return true;
      } catch {
        return false;
      }
    });
  const app = createApp(store, {
    userStore,
    referralStore,
    institutionStore,
    specialtyStore,
    specialtyService,
    professionalStore,
    centerStore,
    appointmentStore,
    clinicalRecordStore,
    clinicalAuditStore,
    clinicalAttachmentStore,
    verifyIdToken,
    setCustomUserClaims,
    revokeRefreshTokens,
    readinessCheck
  });
  const server = app.listen(port, host);

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address();
  const listenPort = typeof address === 'object' && address ? address.port : port;
  console.log(
    JSON.stringify({
      level: 'info',
      message: 'SERVER_LISTENING',
      appEnv: getAppEnv(),
      host,
      port: listenPort
    })
  );

  return {
    app,
    server,
    host,
    port: typeof address === 'object' && address ? address.port : port
  };
}
