import { Router, UrlTree } from '@angular/router';

import { AuthService } from '../../services/auth.service';

export function accountProfileErrorRedirect(
  authService: AuthService,
  router: Router,
): UrlTree | null {
  const error = authService.accountProfileError;
  return error
    ? router.createUrlTree(['/cuenta-estado'], {
        queryParams: {
          reason: 'profile-unavailable',
          error: error.kind,
          ...(error.retryAfterSeconds === null ? {} : { retryAfter: error.retryAfterSeconds }),
        },
      })
    : null;
}
