import { ScheduleSlot } from './schedule';

export interface Professional {
  id: string;
  institutionId: string;
  firstName: string;
  lastName: string;
  licenseNumber: string;
  email: string;
  phone: string;
  specialtyIds: string[];
  userId: string | null;
  availability: ScheduleSlot[];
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
  licenseNumber: string;
  email: string;
  phone?: string;
  specialtyIds?: string[];
  userId?: string | null;
  availability?: ScheduleSlot[];
  active?: boolean;
}

export interface ProfessionalAvailabilityPayload {
  availability: ScheduleSlot[];
}
