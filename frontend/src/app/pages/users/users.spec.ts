import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { UserProfile } from '../../models/user';
import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { Users } from './users';

describe('Users', () => {
  const admin: UserProfile = {
    uid: 'admin-1',
    email: 'admin@example.com',
    displayName: 'Admin',
    photoUrl: null,
    role: 'admin',
    status: 'approved',
    active: true,
  };
  const pending: UserProfile = {
    uid: 'pending-1',
    email: 'new@example.com',
    displayName: 'Nueva Persona',
    photoUrl: null,
    role: null,
    status: 'pending',
    active: false,
  };

  let getUsers: ReturnType<typeof vi.fn>;
  let updateStatus: ReturnType<typeof vi.fn>;
  let updateRole: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getUsers = vi.fn().mockReturnValue(of([admin, pending]));
    updateStatus = vi.fn();
    updateRole = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: UserService, useValue: { getUsers, updateStatus, updateRole } },
        { provide: AuthService, useValue: { accountProfile: admin } },
        { provide: ConfirmDialogService, useValue: { open: () => of(true) } },
        { provide: AppToastService, useValue: { show: vi.fn() } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
  });

  it('prioriza pendientes, calcula el resumen y filtra por texto', () => {
    const component = TestBed.runInInjectionContext(() => new Users());
    component.ngOnInit();

    expect(component.users[0].uid).toBe('pending-1');
    expect(component.pendingCount).toBe(1);
    expect(component.adminCount).toBe(1);
    component.filterText = 'admin@';
    component.applyFilters();
    expect(component.filteredUsers.map((user) => user.uid)).toEqual(['admin-1']);
  });

  it('aprueba un pendiente asignándole el rol seleccionado', () => {
    const approved = {
      ...pending,
      role: 'professional' as const,
      status: 'approved' as const,
      active: true,
    };
    updateStatus.mockReturnValue(of(approved));
    const component = TestBed.runInInjectionContext(() => new Users());
    component.ngOnInit();
    component.draftStatus[pending.uid] = 'approved';
    component.saveStatus(pending);

    expect(updateStatus).toHaveBeenCalledWith('pending-1', 'approved', 'professional');
    expect(component.users.find((user) => user.uid === pending.uid)).toEqual(approved);
  });

  it('restaura los controles e informa cuando falla una actualización', () => {
    updateRole.mockReturnValue(throwError(() => new Error('network')));
    const component = TestBed.runInInjectionContext(() => new Users());
    component.ngOnInit();
    component.draftRole[pending.uid] = 'admin';
    component.saveRole(pending);

    expect(component.draftRole[pending.uid]).toBe('professional');
    expect(component.updating.has(pending.uid)).toBe(false);
  });
});
