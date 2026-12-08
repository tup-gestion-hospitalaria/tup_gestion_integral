export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export interface TimeSlot {
  open: string;
  close: string;
}

export interface DaySchedule {
  enabled: boolean;
  slots: TimeSlot[];
}

export type InstitutionSchedule = Record<DayOfWeek, DaySchedule>;

export interface InstitutionSettingsPayload {
  name: string;
  address: string;
  phone: string;
  email: string;
  schedule: InstitutionSchedule;
}

export interface InstitutionSettings extends InstitutionSettingsPayload {
  id: string;
  configured: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

