export type ClinicalRecordType = 'antecedent' | 'attention' | 'observation' | 'indication';
export interface ClinicalAttachment {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
}
export interface ClinicalRecord {
  id: string;
  patientId: string;
  professionalId: string;
  authorName: string;
  type: ClinicalRecordType;
  content: string;
  appointmentId: string | null;
  correctsRecordId: string | null;
  version: number;
  attachments: ClinicalAttachment[];
  createdAt: string;
  createdBy: string;
}
export interface ClinicalRecordPage {
  items: ClinicalRecord[];
  nextCursor: string | null;
}
export interface ClinicalRecordCreate {
  type: ClinicalRecordType;
  content: string;
  appointmentId?: string | null;
  correctsRecordId?: string | null;
}
