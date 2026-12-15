import { Router, UrlTree } from '@angular/router';

import { AuthService, isTransientAccountProfileError } from '../../services/auth.service';

export function accountProfileErrorRedirect(
  authService: AuthService,
  router: Router,
): UrlTree | null {
  const error = authService.accountProfileError;
  if (!error) return null;

  if (
    authService.accountProfile?.status === 'approved' &&
    isTransientAccountProfileError(error.kind)
  ) {
    return null;
  }

  return router.createUrlTree(['/cuenta-estado'], {
    queryParams: {
      reason: 'profile-unavailable',
      error: error.kind,
      ...(error.retryAfterSeconds === null ? {} : { retryAfter: error.retryAfterSeconds }),
    },
  });
}
