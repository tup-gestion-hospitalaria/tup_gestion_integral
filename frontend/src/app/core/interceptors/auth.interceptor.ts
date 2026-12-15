import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';

const ACCOUNT_AUTHORIZATION_CODES = new Set([
  'ACCOUNT_PENDING',
  'ACCOUNT_REJECTED',
  'ACCOUNT_DISABLED',
  'NO_ROLE',
  'ROLE_CLAIM_MISMATCH',
]);

function isAccountAuthorizationFailure(
  request: HttpRequest<unknown>,
  error: HttpErrorResponse,
): boolean {
  if (error.status === 401) return true;
  if (error.status !== 403) return false;

  const requestUrl = request.url.split('?', 1)[0];
  const isProfileRead =
    request.method === 'GET' &&
    (requestUrl === `${environment.backendApiUrl}/users/me` ||
      requestUrl === `${environment.backendApiUrl}/v1/users/me`);
  const code =
    typeof error.error === 'object' && error.error !== null && 'code' in error.error
      ? String(error.error.code)
      : null;

  return isProfileRead || (code !== null && ACCOUNT_AUTHORIZATION_CODES.has(code));
}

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
        catchError((error: HttpErrorResponse) => {
          if (isAccountAuthorizationFailure(request, error)) {
            const code =
              typeof error.error === 'object' && error.error !== null && 'code' in error.error
                ? String(error.error.code)
                : null;
            authService.handleAuthorizationFailure(error.status, authorizationContext, code);
          }
          return throwError(() => error);
        }),
      ),
    ),
  );
};
