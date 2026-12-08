export type UserRole = 'admin' | 'administrative' | 'professional';
export type StoredUserRole = UserRole | 'user';
export type UserStatus = 'pending' | 'approved' | 'rejected' | 'disabled';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  role: StoredUserRole | null;
  status: UserStatus;
  active: boolean;
  institutionId?: string | null;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface UpdateOwnProfile {
  displayName: string;
  photoUrl: string | null;
}
