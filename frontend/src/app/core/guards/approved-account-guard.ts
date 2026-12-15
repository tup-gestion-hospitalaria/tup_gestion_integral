import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { accountProfileErrorRedirect } from './account-profile-error';

export const approvedAccountGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const authService = inject(AuthService);

  await authService.waitForAuthState();

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url },
    });
  }

  const profileError = accountProfileErrorRedirect(authService, router);
  if (profileError) return profileError;

  const status = authService.accountProfile?.status;

  if (status !== 'approved') {
    return router.createUrlTree(['/cuenta-estado']);
  }

  return true;
};
