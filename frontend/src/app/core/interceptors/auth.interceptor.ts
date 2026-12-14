import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const authorizationContext = authService.getAuthorizationRequestContext();
  const user = authorizationContext?.user;

  if (!request.url.startsWith(environment.backendApiUrl) || !user) {
    return next(request);
  }

  return from(user.getIdToken()).pipe(
    switchMap((token) =>
      next(
        request.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        }),
      ).pipe(
        catchError((error: { status?: number }) => {
          if (error.status === 401 || error.status === 403) {
            authService.handleAuthorizationFailure(error.status, authorizationContext);
          }
          return throwError(() => error);
        }),
      ),
    ),
  );
};
