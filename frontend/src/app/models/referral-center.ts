export interface ReferralCenter {
  id: string;
  institutionId: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  services: string[];
  active: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ReferralCenterPayload {
  name: string;
  address: string;
  city: string;
  phone?: string;
  email?: string;
  services: string[];
}
