import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import { UserProfile } from '../models/user';
import { AuthService } from './auth.service';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;
  let authService: {
    getAccountProfile: ReturnType<typeof vi.fn>;
    getAuthorizationRequestContext: ReturnType<typeof vi.fn>;
    updateCachedAccountProfile: ReturnType<typeof vi.fn>;
  };

  const user: UserProfile = {
    uid: 'user/1',
    email: 'ana@example.com',
    displayName: 'Ana',
    photoUrl: null,
    role: 'user',
    status: 'approved',
    active: true,
  };
  beforeEach(() => {
    authService = {
      getAccountProfile: vi.fn(),
      getAuthorizationRequestContext: vi.fn().mockReturnValue(null),
      updateCachedAccountProfile: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authService },
      ],
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('actualiza el perfil propio', async () => {
    const payload = { displayName: 'Ana Pérez', photoUrl: null };
    const result = firstValueFrom(service.updateMe(payload));
    const request = httpMock.expectOne(`${environment.backendApiUrl}/users/me`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(payload);
    request.flush({ ...user, ...payload });
    expect((await result).displayName).toBe('Ana Pérez');
    expect(authService.updateCachedAccountProfile).toHaveBeenCalledWith(
      { ...user, ...payload },
      null,
    );
  });

  it('lista usuarios y codifica el uid al actualizar el rol', async () => {
    const listResult = firstValueFrom(service.getUsers());
    const listRequest = httpMock.expectOne(`${environment.backendApiUrl}/users`);
    expect(listRequest.request.method).toBe('GET');
    listRequest.flush([user]);
    expect(await listResult).toEqual([user]);

    const roleResult = firstValueFrom(service.updateRole(user.uid, 'admin'));
    const roleRequest = httpMock.expectOne(`${environment.backendApiUrl}/users/user%2F1/role`);
    expect(roleRequest.request.method).toBe('PATCH');
    expect(roleRequest.request.body).toEqual({ role: 'admin' });
    roleRequest.flush({ ...user, role: 'admin' });
    expect((await roleResult).role).toBe('admin');
  });

  it('aprueba una cuenta sin rol asignando el rol elegido en la misma operación', async () => {
    const result = firstValueFrom(service.updateStatus('pending-1', 'approved', 'professional'));
    const request = httpMock.expectOne(`${environment.backendApiUrl}/users/pending-1/status`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'approved', role: 'professional' });
    request.flush({ ...user, uid: 'pending-1' });
    expect((await result).status).toBe('approved');
  });

  it('obtiene el perfil actual desde la carga centralizada de autenticación', async () => {
    authService.getAccountProfile.mockResolvedValue(user);
    const result = firstValueFrom(service.getMe());

    await expect(result).resolves.toEqual(user);
    expect(authService.getAccountProfile).toHaveBeenCalledTimes(1);
  });

  it('propaga los errores de la carga centralizada del perfil', async () => {
    authService.getAccountProfile.mockRejectedValue({ status: 401 });
    const result = firstValueFrom(service.getMe());

    await expect(result).rejects.toMatchObject({ status: 401 });
  });
});
