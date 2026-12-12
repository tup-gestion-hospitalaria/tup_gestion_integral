import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

export const clinicalRecordGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.waitForAuthState();
  return auth.accountProfile?.status === 'approved' &&
    auth.accountProfile.active !== false &&
    auth.accountProfile.role === 'professional' &&
    !!auth.accountProfile.institutionId
    ? true
    : router.createUrlTree(['/items']);
};
