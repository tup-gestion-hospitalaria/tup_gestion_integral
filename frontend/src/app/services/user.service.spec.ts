import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../environments/environment';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches the current user profile from /users/me', async () => {
    const profile = {
      uid: 'u-1',
      email: 'user@example.com',
      displayName: 'User',
      photoUrl: null,
      role: 'user' as const,
      status: 'approved' as const,
      active: true,
    };

    const promise = firstValueFrom(service.getMe());
    const req = httpMock.expectOne(`${environment.backendApiUrl}/users/me`);
    expect(req.request.method).toBe('GET');
    req.flush(profile);

    await expect(promise).resolves.toEqual(profile);
  });

  it('propagates HTTP errors', async () => {
    const promise = firstValueFrom(service.getMe());
    const req = httpMock.expectOne(`${environment.backendApiUrl}/users/me`);
    req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    await expect(promise).rejects.toMatchObject({ status: 401 });
  });
});
