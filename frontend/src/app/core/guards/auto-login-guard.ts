import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { accountProfileErrorRedirect } from './account-profile-error';

export const autoLoginGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const authService = inject(AuthService);

  await authService.waitForAuthState();

  if (authService.isAuthenticated()) {
    const profileError = accountProfileErrorRedirect(authService, router);
    if (profileError) return profileError;
    if (authService.accountProfile?.status && authService.accountProfile.status !== 'approved') {
      return router.createUrlTree(['/cuenta-estado']);
    }
    return router.createUrlTree(['/items']);
  }

  return true;
};
