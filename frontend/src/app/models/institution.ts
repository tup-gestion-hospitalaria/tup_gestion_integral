import { ScheduleSlot } from './schedule';

export interface Institution {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  active: boolean;
  openingHours: ScheduleSlot[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface InstitutionPatchPayload {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  active?: boolean;
  openingHours?: ScheduleSlot[];
}
