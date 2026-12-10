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
