import { cuilCheckDigitFromBody } from '../../src/cuil-utils.js';

export const EMULATOR_PROJECT_ID = 'demo-tup-gestion-integral';

export const EMULATOR_MAIN_INSTITUTION_ID = 'inst-hospital-italiano';

export const SEED_AUDIT = {
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'system',
  updatedBy: 'system'
};

export function cuilForDni(dni, sex) {
  const padded = String(dni).replace(/\D/g, '').padStart(8, '0').slice(-8);
  const prefix = sex === 'F' ? '27' : sex === 'M' ? '20' : '23';
  const base = `${prefix}${padded}`;
  return `${base}${cuilCheckDigitFromBody(base)}`;
}

export const WEEKDAY_AVAILABILITY = [
  { dayOfWeek: 1, startTime: '09:00', endTime: '13:00' },
  { dayOfWeek: 2, startTime: '09:00', endTime: '13:00' },
  { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' },
  { dayOfWeek: 4, startTime: '09:00', endTime: '13:00' },
  { dayOfWeek: 5, startTime: '09:00', endTime: '13:00' }
];

export const emulatorUsers = [
  {
    uid: 'user-1',
    email: 'user@example.test',
    password: 'User1234!',
    displayName: 'Usuario de prueba',
    role: 'user'
  },
  {
    uid: 'admin-1',
    email: 'admin@example.test',
    password: 'Admin1234!',
    displayName: 'Administrador de prueba',
    role: 'admin'
  },
  {
    uid: 'administrative-1',
    email: 'administrative@example.test',
    password: 'Administrative1234!',
    displayName: 'Personal administrativo de prueba',
    role: 'administrative'
  },
  {
    uid: 'professional-1',
    email: 'professional@example.test',
    password: 'Professional1234!',
    displayName: 'Profesional de prueba',
    role: 'professional'
  }
];

export function buildPatientBusinessFields(overrides = {}) {
  return {
    fullName: 'Ana',
    lastName: 'Pérez',
    documentNumber: '30123456',
    birthDate: '15-03-1990',
    email: 'ana@example.test',
    phone: '',
    contactPreference: '',
    contactHours: '',
    city: 'La Plata',
    country: 'Argentina',
    privateCare: false,
    insuranceName: 'OSDE',
    affiliateNumber: '123456',
    plan: '',
    picture: 'https://example.test/ana.jpg',
    active: true,
    ...overrides
  };
}

export const emulatorInstitutions = [
  {
    id: 'inst-hospital-italiano',
    name: 'Hospital Italiano de La Plata',
    active: true,
    openingHours: [
      { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 2, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 3, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 4, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 5, startTime: '08:00', endTime: '18:00' }
    ],
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  },
  {
    id: 'inst-san-martin',
    name: 'Hospital San Martín',
    active: true,
    openingHours: [
      { dayOfWeek: 1, startTime: '07:00', endTime: '20:00' },
      { dayOfWeek: 2, startTime: '07:00', endTime: '20:00' },
      { dayOfWeek: 3, startTime: '07:00', endTime: '20:00' },
      { dayOfWeek: 4, startTime: '07:00', endTime: '20:00' },
      { dayOfWeek: 5, startTime: '07:00', endTime: '20:00' },
      { dayOfWeek: 6, startTime: '08:00', endTime: '13:00' }
    ],
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedBy: 'system'
  }
];

export const emulatorSpecialties = [
  { id: 'spec-cardiologia', name: 'Cardiología', active: true },
  { id: 'spec-clinica', name: 'Clínica médica', active: true },
  { id: 'spec-pediatria', name: 'Pediatría', active: true },
  { id: 'spec-ginecologia', name: 'Ginecología', active: true },
  { id: 'spec-traumatologia', name: 'Traumatología', active: true },
  { id: 'spec-dermatologia', name: 'Dermatología', active: true }
];

export const emulatorProfessionals = [
  {
    id: 'prof-01',
    firstName: 'Ana',
    lastName: 'Gómez',
    documentType: 'DNI',
    documentNumber: '28123456',
    cuil: cuilForDni('28123456', 'F'),
    birthDate: '12-04-1982',
    sex: 'F',
    licenseNumber: 'MP 45231',
    licenseJurisdiction: 'CABA',
    profession: 'medico',
    email: 'ana.gomez@hospital-italiano.test',
    phone: '2215551001',
    landline: '2214001001',
    specialtyIds: ['spec-cardiologia'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: true
  },
  {
    id: 'prof-02',
    firstName: 'Juan',
    lastName: 'Pérez',
    documentType: 'DNI',
    documentNumber: '30111222',
    cuil: cuilForDni('30111222', 'M'),
    birthDate: '03-11-1978',
    sex: 'M',
    licenseNumber: 'MP 38901',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'juan.perez@hospital-italiano.test',
    phone: '2215551002',
    landline: '',
    specialtyIds: ['spec-clinica'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: true
  },
  {
    id: 'prof-03',
    firstName: 'María',
    lastName: 'Rodríguez',
    documentType: 'DNI',
    documentNumber: '32987654',
    cuil: cuilForDni('32987654', 'F'),
    birthDate: '22-08-1990',
    sex: 'F',
    licenseNumber: 'MP 51002',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'maria.rodriguez@hospital-italiano.test',
    phone: '2215551003',
    landline: '',
    specialtyIds: ['spec-pediatria'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: true
  },
  {
    id: 'prof-04',
    firstName: 'Carlos',
    lastName: 'Fernández',
    documentType: 'DNI',
    documentNumber: '28456789',
    cuil: cuilForDni('28456789', 'M'),
    birthDate: '15-01-1975',
    sex: 'M',
    licenseNumber: 'MP 27888',
    licenseJurisdiction: 'CABA',
    profession: 'medico',
    email: 'carlos.fernandez@hospital-italiano.test',
    phone: '2215551004',
    landline: '2214001004',
    specialtyIds: ['spec-traumatologia'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: true
  },
  {
    id: 'prof-05',
    firstName: 'Laura',
    lastName: 'Martínez',
    documentType: 'DNI',
    documentNumber: '31222333',
    cuil: cuilForDni('31222333', 'F'),
    birthDate: '09-06-1988',
    sex: 'F',
    licenseNumber: 'MP 60111',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'laura.martinez@hospital-italiano.test',
    phone: '2215551005',
    landline: '',
    specialtyIds: ['spec-ginecologia'],
    userId: null,
    availability: [],
    active: true
  },
  {
    id: 'prof-06',
    firstName: 'Diego',
    lastName: 'Sánchez',
    documentType: 'DNI',
    documentNumber: '29333444',
    cuil: cuilForDni('29333444', 'M'),
    birthDate: '30-12-1980',
    sex: 'M',
    licenseNumber: 'MP 33445',
    licenseJurisdiction: 'CABA',
    profession: 'medico',
    email: 'diego.sanchez@hospital-italiano.test',
    phone: '2215551006',
    landline: '',
    specialtyIds: ['spec-dermatologia'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: false
  },
  {
    id: 'prof-07',
    firstName: 'Patricia',
    lastName: 'López',
    documentType: 'DNI',
    documentNumber: '27444555',
    cuil: cuilForDni('27444555', 'F'),
    birthDate: '18-02-1972',
    sex: 'F',
    licenseNumber: 'MP 19220',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'patricia.lopez@hospital-italiano.test',
    phone: '2215551007',
    landline: '',
    specialtyIds: ['spec-cardiologia'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: false
  },
  {
    id: 'prof-08',
    firstName: 'Roberto',
    lastName: 'Díaz',
    documentType: 'DNI',
    documentNumber: '30555666',
    cuil: cuilForDni('30555666', 'M'),
    birthDate: '07-09-1985',
    sex: 'M',
    licenseNumber: 'MP 47890',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'professional@example.test',
    phone: '2215551008',
    landline: '',
    specialtyIds: ['spec-clinica'],
    userId: 'professional-1',
    availability: WEEKDAY_AVAILABILITY,
    active: true
  },
  {
    id: 'prof-09',
    firstName: 'Sofía',
    lastName: 'Ruiz',
    documentType: 'DNI',
    documentNumber: '33666777',
    cuil: cuilForDni('33666777', 'F'),
    birthDate: '25-05-1993',
    sex: 'F',
    licenseNumber: 'MP 55221',
    licenseJurisdiction: 'CABA',
    profession: 'medico',
    email: 'sofia.ruiz@hospital-italiano.test',
    phone: '2215551009',
    landline: '',
    specialtyIds: ['spec-pediatria'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: true
  },
  {
    id: 'prof-10',
    firstName: 'Martín',
    lastName: 'Torres',
    documentType: 'DNI',
    documentNumber: '29777888',
    cuil: cuilForDni('29777888', 'M'),
    birthDate: '14-10-1979',
    sex: 'M',
    licenseNumber: 'MN 67890',
    licenseJurisdiction: 'Nacional',
    profession: 'medico',
    email: 'martin.torres@hospital-italiano.test',
    phone: '2215551010',
    landline: '',
    specialtyIds: ['spec-traumatologia'],
    userId: null,
    availability: WEEKDAY_AVAILABILITY,
    active: true
  }
];

export const emulatorPatients = [
  {
    id: 'patient-1',
    ...buildPatientBusinessFields({
      fullName: 'Ana',
      lastName: 'Perez',
      documentNumber: '30123456',
      email: 'ana@example.test'
    })
  },
  {
    id: 'patient-2',
    ...buildPatientBusinessFields({
      fullName: 'Juan',
      lastName: 'Lopez',
      documentNumber: '28987654',
      birthDate: '20-07-1985',
      email: 'juan@example.test',
      city: 'Berisso',
      picture: 'https://example.test/juan.jpg'
    })
  }
];
