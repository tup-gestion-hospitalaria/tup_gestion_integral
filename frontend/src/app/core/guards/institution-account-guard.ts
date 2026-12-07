import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { firstValueFrom } from 'rxjs';

export const institutionAccountGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const authService = inject(AuthService);
  const userService = inject(UserService);

  await authService.waitForAuthState();

  if (!authService.isAuthenticated()) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url },
    });
  }

  if (authService.accountProfile?.status !== 'approved') {
    return router.createUrlTree(['/cuenta-estado']);
  }

  const profile =
    authService.accountProfile ?? (await firstValueFrom(userService.getMe()).catch(() => null));

  if (!profile?.institutionId) {
    if (profile?.role === 'admin') {
      return router.createUrlTree(['/institucion']);
    }

    return router.createUrlTree(['/cuenta-estado']);
  }

  return true;
};
