import { ScheduleSlot } from './schedule';

export type DocumentType = 'DNI' | 'LC' | 'LE' | 'PAS';

export type ProfessionalSex = 'F' | 'M' | 'X';

export type ProfessionalProfession =
  | 'medico'
  | 'enfermeria'
  | 'kinesiologia'
  | 'psicologia'
  | 'nutricion'
  | 'odontologia'
  | 'bioquimica'
  | 'farmacia'
  | 'obstetricia'
  | 'trabajo_social'
  | 'otro';

export interface Professional {
  id: string;
  institutionId: string;
  firstName: string;
  lastName: string;
  documentType: DocumentType | '';
  documentNumber: string;
  cuil: string;
  birthDate: string;
  sex: ProfessionalSex | '';
  licenseNumber: string;
  licenseJurisdiction: string;
  profession: ProfessionalProfession | '';
  email: string;
  phone: string;
  landline: string;
  specialtyIds: string[];
  userId: string | null;
  availability: ScheduleSlot[];
  appointmentDurationMinutes: number;
  acceptsOverbookings: boolean;
  active: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ProfessionalListParams {
  page?: number;
  limit?: number;
  q?: string;
  specialtyId?: string;
  active?: boolean;
  sort?: 'lastName' | 'firstName' | 'licenseNumber' | 'email' | 'createdAt';
  order?: 'asc' | 'desc';
}

export interface ProfessionalPage {
  items: Professional[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProfessionalWritePayload {
  firstName: string;
  lastName: string;
  documentType: DocumentType;
  documentNumber: string;
  cuil: string;
  birthDate: string;
  sex: ProfessionalSex;
  licenseNumber: string;
  licenseJurisdiction: string;
  profession: ProfessionalProfession;
  email: string;
  phone?: string;
  landline?: string;
  specialtyIds?: string[];
  userId?: string | null;
  availability?: ScheduleSlot[];
  appointmentDurationMinutes?: number;
  acceptsOverbookings?: boolean;
  active?: boolean;
}

export interface ProfessionalAvailabilityPayload {
  availability: ScheduleSlot[];
}

export interface ProfessionalIdentityMatch {
  id: string;
  firstName: string;
  lastName: string;
  matchedBy: 'document' | 'cuil';
}

export interface ProfessionalIdentityCheckResult {
  duplicate: boolean;
  match?: ProfessionalIdentityMatch;
}

export const DOCUMENT_TYPES: DocumentType[] = ['DNI', 'LC', 'LE', 'PAS'];

export const PROFESSIONAL_SEX_OPTIONS: ProfessionalSex[] = ['F', 'M', 'X'];

export const PROFESSIONAL_PROFESSIONS: ProfessionalProfession[] = [
  'medico',
  'enfermeria',
  'kinesiologia',
  'psicologia',
  'nutricion',
  'odontologia',
  'bioquimica',
  'farmacia',
  'obstetricia',
  'trabajo_social',
  'otro',
];

export const LICENSE_JURISDICTIONS = [
  'Nacional',
  'Buenos Aires',
  'CABA',
  'Catamarca',
  'Chaco',
  'Chubut',
  'Córdoba',
  'Corrientes',
  'Entre Ríos',
  'Formosa',
  'Jujuy',
  'La Pampa',
  'La Rioja',
  'Mendoza',
  'Misiones',
  'Neuquén',
  'Río Negro',
  'Salta',
  'San Juan',
  'San Luis',
  'Santa Cruz',
  'Santa Fe',
  'Santiago del Estero',
  'Tierra del Fuego',
  'Tucumán',
] as const;
