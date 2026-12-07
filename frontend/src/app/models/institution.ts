import { ScheduleSlot } from './schedule';

export interface Institution {
  id: string;
  name: string;
  active: boolean;
  openingHours: ScheduleSlot[];
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface InstitutionCreatePayload {
  name: string;
  openingHours?: ScheduleSlot[];
}

export interface InstitutionPatchPayload {
  name?: string;
  active?: boolean;
  openingHours?: ScheduleSlot[];
}
