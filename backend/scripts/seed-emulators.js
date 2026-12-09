import { resetAndSeedEmulators } from '../test/support/emulators.js';

try {
  const result = await resetAndSeedEmulators();
  console.log(
    `Fixtures cargados: ${result.users} usuarios, ${result.patients} pacientes, ${result.institutions} instituciones, ${result.specialties} especialidades y ${result.professionals} profesionales.`
  );
} catch (error) {
  console.error('No se pudieron cargar los fixtures del emulador:', error);
  process.exitCode = 1;
}
