export type AppointmentStatus = 'pending' | 'confirmed' | 'attended' | 'cancelled' | 'absent';

export interface Appointment {
  id: string;
  institutionId: string;
  professionalId: string;
  specialtyId: string | null;
  patientId: string;
  startsAt: string;
  endsAt: string;
  date: string;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  history?: AppointmentEvent[];
}

export interface AppointmentEvent {
  id: string;
  action: string;
  at: string;
  actorId: string;
  fromStatus: AppointmentStatus | null;
  toStatus: AppointmentStatus | null;
  changes?: Record<string, unknown> | null;
}

export interface AppointmentListParams {
  from?: string;
  to?: string;
  professionalId?: string;
  specialtyId?: string;
  patientId?: string;
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}

export interface AppointmentListPage {
  items: Appointment[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AppointmentCreatePayload {
  professionalId: string;
  specialtyId: string;
  patientId: string;
  startsAt: string;
  endsAt: string;
  reason?: string | null;
  notes?: string | null;
}

export interface AppointmentPatchPayload {
  version: number;
  startsAt?: string;
  endsAt?: string;
  reason?: string | null;
  notes?: string | null;
}

export interface AppointmentTransitionPayload {
  status: AppointmentStatus;
  version: number;
  reason?: string | null;
}
