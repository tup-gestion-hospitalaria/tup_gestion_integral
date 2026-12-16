import { cuilCheckDigitFromBody } from '../../src/cuil-utils.js';

export const EMULATOR_PROJECT_ID = 'demo-tup-gestion-integral';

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
    address: 'Calle 51 1725, La Plata',
    phone: '+54 221 453-5000',
    email: 'contacto@hospital-italiano.example',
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
    address: 'Avenida 1 1600, La Plata',
    phone: '+54 221 425-1717',
    email: 'contacto@hospital-san-martin.example',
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

const emulatorAudit = {
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  createdBy: 'system',
  updatedBy: 'system'
};

export const emulatorSpecialties = [
  {
    id: 'spec-seed-cardio',
    institutionId: 'inst-hospital-italiano',
    name: 'Cardiología',
    category: 'Especialidades Clínicas',
    active: true,
    ...emulatorAudit
  },
  {
    id: 'spec-seed-clinica',
    institutionId: 'inst-hospital-italiano',
    name: 'Clínica Médica',
    category: 'Clínicas Básicas y Medicina Interna',
    active: true,
    ...emulatorAudit
  },
  {
    id: 'spec-seed-pediatria',
    institutionId: 'inst-hospital-italiano',
    name: 'Pediatría',
    category: 'Clínicas Básicas y Medicina Interna',
    active: true,
    ...emulatorAudit
  }
];

function weekdayAvailability(startTime, endTime) {
  return [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startTime, endTime }));
}

function buildSeedCuil(sex, documentNumber) {
  const prefix = sex === 'F' ? '27' : '20';
  const dni = String(documentNumber).padStart(8, '0').slice(-8);
  const body = `${prefix}${dni}`;
  const checkDigit = cuilCheckDigitFromBody(body);
  return `${body}${checkDigit}`;
}

const baseEmulatorProfessionals = [
  {
    id: 'pro-seed-1',
    institutionId: 'inst-hospital-italiano',
    firstName: 'Laura',
    lastName: 'Gómez',
    documentType: 'DNI',
    documentNumber: '25123456',
    cuil: '27251234561',
    birthDate: '10-05-1980',
    sex: 'F',
    licenseNumber: '45210',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'laura.gomez@example.test',
    phone: '2215551001',
    landline: '',
    specialtyIds: ['spec-seed-cardio'],
    userId: 'professional-1',
    availability: weekdayAvailability('08:00', '12:00'),
    appointmentDurationMinutes: 30,
    active: true,
    ...emulatorAudit
  },
  {
    id: 'pro-seed-2',
    institutionId: 'inst-hospital-italiano',
    firstName: 'Martín',
    lastName: 'Ruiz',
    documentType: 'DNI',
    documentNumber: '20111222',
    cuil: '23201112222',
    birthDate: '22-08-1975',
    sex: 'M',
    licenseNumber: '31880',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'martin.ruiz@example.test',
    phone: '2215551002',
    landline: '',
    specialtyIds: ['spec-seed-cardio'],
    userId: null,
    availability: weekdayAvailability('14:00', '18:00'),
    appointmentDurationMinutes: 30,
    active: true,
    ...emulatorAudit
  },
  {
    id: 'pro-seed-3',
    institutionId: 'inst-hospital-italiano',
    firstName: 'Elena',
    lastName: 'Vidal',
    documentType: 'DNI',
    documentNumber: '27999887',
    cuil: '27279998877',
    birthDate: '03-11-1982',
    sex: 'F',
    licenseNumber: '52100',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'elena.vidal@example.test',
    phone: '2215551003',
    landline: '',
    specialtyIds: ['spec-seed-clinica'],
    userId: null,
    availability: weekdayAvailability('08:00', '18:00'),
    appointmentDurationMinutes: 30,
    active: true,
    ...emulatorAudit
  },
  {
    id: 'pro-seed-4',
    institutionId: 'inst-hospital-italiano',
    firstName: 'Pablo',
    lastName: 'Núñez',
    documentType: 'DNI',
    documentNumber: '23444555',
    cuil: '20234445554',
    birthDate: '18-01-1988',
    sex: 'M',
    licenseNumber: '61020',
    licenseJurisdiction: 'Buenos Aires',
    profession: 'medico',
    email: 'pablo.nunez@example.test',
    phone: '2215551004',
    landline: '',
    specialtyIds: ['spec-seed-pediatria'],
    userId: null,
    availability: weekdayAvailability('09:00', '17:00'),
    appointmentDurationMinutes: 30,
    active: true,
    ...emulatorAudit
  }
];

const SEED_SPECIALTY_IDS = ['spec-seed-cardio', 'spec-seed-clinica', 'spec-seed-pediatria'];
const SEED_CITIES = ['La Plata', 'Berisso', 'Ensenada'];

function buildExtraPatients(fromIndex, toIndex) {
  const patients = [];
  for (let index = fromIndex; index <= toIndex; index += 1) {
    const documentNumber = String(38_000_000 + index * 137).slice(0, 8);
    patients.push({
      id: `patient-${index}`,
      ...buildPatientBusinessFields({
        fullName: `Nombre${index}`,
        lastName: `Apellido${index}`,
        documentNumber,
        birthDate: `${String((index % 28) + 1).padStart(2, '0')}-07-${1975 + (index % 25)}`,
        email: `patient${index}@example.test`,
        city: SEED_CITIES[index % SEED_CITIES.length],
        picture: `https://example.test/patient-${index}.jpg`,
        affiliateNumber: String(200_000 + index)
      })
    });
  }
  return patients;
}

function buildExtraProfessionals(fromIndex, toIndex) {
  const shiftWindows = [
    ['08:00', '12:00'],
    ['14:00', '18:00'],
    ['09:00', '13:00'],
    ['10:00', '16:00'],
    ['08:00', '14:00']
  ];
  const professionals = [];

  for (let index = fromIndex; index <= toIndex; index += 1) {
    const sex = index % 2 === 0 ? 'F' : 'M';
    const documentNumber = String(24_000_000 + index * 173).slice(-8);
    const [startTime, endTime] = shiftWindows[index % shiftWindows.length];

    professionals.push({
      id: `pro-seed-${index}`,
      institutionId: 'inst-hospital-italiano',
      firstName: `Medico${index}`,
      lastName: `Seed`,
      documentType: 'DNI',
      documentNumber,
      cuil: buildSeedCuil(sex, documentNumber),
      birthDate: `${String((index % 28) + 1).padStart(2, '0')}-04-${1970 + (index % 20)}`,
      sex,
      licenseNumber: String(62_000 + index),
      licenseJurisdiction: 'Buenos Aires',
      profession: 'medico',
      email: `medico${index}@example.test`,
      phone: `221555${1000 + index}`,
      landline: '',
      specialtyIds: [SEED_SPECIALTY_IDS[index % SEED_SPECIALTY_IDS.length]],
      userId: null,
      availability:
        index > 20 && index < 60 ? [] : weekdayAvailability(startTime, endTime),
      appointmentDurationMinutes: 30,
      active: true,
      ...emulatorAudit
    });
  }

  return professionals;
}

export const emulatorProfessionals = [
  ...baseEmulatorProfessionals,
  ...buildExtraProfessionals(5, 60)
];

const baseEmulatorPatients = [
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
  },
  {
    id: 'patient-3',
    ...buildPatientBusinessFields({
      fullName: 'María',
      lastName: 'Fernández',
      documentNumber: '31222333',
      email: 'maria.fernandez@example.test'
    })
  },
  {
    id: 'patient-4',
    ...buildPatientBusinessFields({
      fullName: 'Carlos',
      lastName: 'Díaz',
      documentNumber: '32444555',
      email: 'carlos.diaz@example.test',
      city: 'Ensenada'
    })
  },
  {
    id: 'patient-5',
    ...buildPatientBusinessFields({
      fullName: 'Lucía',
      lastName: 'Romero',
      documentNumber: '33555666',
      email: 'lucia.romero@example.test'
    })
  },
  {
    id: 'patient-6',
    ...buildPatientBusinessFields({
      fullName: 'Diego',
      lastName: 'Sosa',
      documentNumber: '34666777',
      email: 'diego.sosa@example.test'
    })
  },
  {
    id: 'patient-7',
    ...buildPatientBusinessFields({
      fullName: 'Valentina',
      lastName: 'Méndez',
      documentNumber: '35777888',
      email: 'valentina.mendez@example.test'
    })
  },
  {
    id: 'patient-8',
    ...buildPatientBusinessFields({
      fullName: 'Facundo',
      lastName: 'Acosta',
      documentNumber: '36888999',
      email: 'facundo.acosta@example.test'
    })
  },
  {
    id: 'patient-9',
    ...buildPatientBusinessFields({
      fullName: 'Sofía',
      lastName: 'Ríos',
      documentNumber: '37999000',
      email: 'sofia.rios@example.test'
    })
  },
  {
    id: 'patient-10',
    ...buildPatientBusinessFields({
      fullName: 'Tomás',
      lastName: 'Benítez',
      documentNumber: '38000111',
      email: 'tomas.benitez@example.test'
    })
  }
];

export const emulatorPatients = [
  ...baseEmulatorPatients,
  ...buildExtraPatients(11, 50)
];
