import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let authService: {
    getAuthorizationRequestContext: ReturnType<typeof vi.fn>;
    handleAuthorizationFailure: ReturnType<typeof vi.fn>;
  };
  let lastRequest: HttpRequest<unknown> | undefined;

  const next = (request: HttpRequest<unknown>) => {
    lastRequest = request;
    return of(new HttpResponse({ body: [] }));
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    lastRequest = undefined;
    authService = {
      getAuthorizationRequestContext: vi.fn(),
      handleAuthorizationFailure: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: authService }],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  async function runInterceptor(url: string) {
    const request = new HttpRequest('GET', url);
    await TestBed.runInInjectionContext(() => firstValueFrom(authInterceptor(request, next)));
  }

  it('does not add Authorization for non-API URLs', async () => {
    authService.getAuthorizationRequestContext.mockReturnValue({
      user: { getIdToken: vi.fn().mockResolvedValue('token') },
      profileGeneration: 0,
    });

    await runInterceptor('https://example.com/data');

    expect(lastRequest?.headers.has('Authorization')).toBe(false);
  });

  it('does not add Authorization when there is no user', async () => {
    authService.getAuthorizationRequestContext.mockReturnValue(null);

    await runInterceptor(`${environment.backendApiUrl}/healthsites`);

    expect(lastRequest?.headers.has('Authorization')).toBe(false);
  });

  it('adds Bearer token for backend API requests when user is signed in', async () => {
    authService.getAuthorizationRequestContext.mockReturnValue({
      user: { getIdToken: vi.fn().mockResolvedValue('test-token') },
      profileGeneration: 0,
    });

    await runInterceptor(`${environment.backendApiUrl}/healthsites`);

    expect(lastRequest?.headers.get('Authorization')).toBe('Bearer test-token');
  });

  it.each([
    [401, `${environment.backendApiUrl}/patients`, undefined],
    [403, `${environment.backendApiUrl}/users/me`, undefined],
    [403, `${environment.backendApiUrl}/patients`, 'ACCOUNT_DISABLED'],
  ] as const)('invalidates the profile after account-wide HTTP %s', async (status, url, code) => {
    const context = {
      user: { getIdToken: vi.fn().mockResolvedValue('test-token') },
      profileGeneration: 0,
    };
    authService.getAuthorizationRequestContext.mockReturnValue(context);
    const request = new HttpRequest('GET', url);
    const nextWithError = () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status,
            statusText: 'Denied',
            error: code ? { code } : undefined,
          }),
      );

    await expect(
      TestBed.runInInjectionContext(() => firstValueFrom(authInterceptor(request, nextWithError))),
    ).rejects.toMatchObject({ status });
    expect(authService.handleAuthorizationFailure).toHaveBeenCalledWith(status, context);
  });

  it('keeps the profile after a resource-specific HTTP 403', async () => {
    const context = {
      user: { getIdToken: vi.fn().mockResolvedValue('test-token') },
      profileGeneration: 0,
    };
    authService.getAuthorizationRequestContext.mockReturnValue(context);
    const request = new HttpRequest(
      'GET',
      `${environment.backendApiUrl}/v1/patients/patient-1/clinical-records`,
    );
    const nextWithError = () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            statusText: 'Forbidden',
            error: { code: 'CLINICAL_ACCESS_DENIED' },
          }),
      );

    await expect(
      TestBed.runInInjectionContext(() => firstValueFrom(authInterceptor(request, nextWithError))),
    ).rejects.toMatchObject({ status: 403 });
    expect(authService.handleAuthorizationFailure).not.toHaveBeenCalled();
  });
});
