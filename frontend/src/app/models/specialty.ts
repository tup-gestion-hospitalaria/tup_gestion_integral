export interface Specialty {
  id: string;
  institutionId: string;
  name: string;
  active: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SpecialtyWritePayload {
  name: string;
  active?: boolean;
}
