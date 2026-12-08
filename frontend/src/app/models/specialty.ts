export interface Specialty {
  id: string;
  institutionId: string;
  name: string;
  category?: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SpecialtyWritePayload {
  name: string;
  category?: string;
  active?: boolean;
}
