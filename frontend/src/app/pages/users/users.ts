import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { StoredUserRole, UserProfile, UserRole, UserStatus } from '../../models/user';
import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { UiState } from '../../shared/ui-state';

type RoleFilter = UserRole | 'all' | 'unassigned';
type StatusFilter = UserStatus | 'all';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    TranslateModule,
    UiState,
  ],
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class Users implements OnInit {
  private readonly userService = inject(UserService);
  private readonly authService = inject(AuthService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  users: UserProfile[] = [];
  filteredUsers: UserProfile[] = [];
  filterText = '';
  statusFilter: StatusFilter = 'all';
  roleFilter: RoleFilter = 'all';
  isLoading = true;
  hasLoadError = false;
  readonly updating = new Set<string>();
  readonly draftRole: Record<string, UserRole> = {};
  readonly draftStatus: Record<string, UserStatus> = {};

  ngOnInit(): void {
    this.loadUsers();
  }

  get pendingCount(): number {
    return this.users.filter((user) => user.status === 'pending').length;
  }

  get approvedCount(): number {
    return this.users.filter((user) => user.status === 'approved').length;
  }

  get adminCount(): number {
    return this.users.filter((user) => user.role === 'admin').length;
  }

  retryLoad(): void {
    this.loadUsers();
  }

  applyFilters(): void {
    const search = this.filterText.trim().toLocaleLowerCase('es');
    this.filteredUsers = this.users.filter((user) => {
      const matchesText =
        !search ||
        user.displayName?.toLocaleLowerCase('es').includes(search) ||
        user.email.toLocaleLowerCase('es').includes(search) ||
        user.uid.toLocaleLowerCase('es').includes(search);
      const matchesStatus = this.statusFilter === 'all' || user.status === this.statusFilter;
      const matchesRole =
        this.roleFilter === 'all' ||
        (this.roleFilter === 'unassigned'
          ? user.role === null
          : this.roleFilter === 'professional'
            ? user.role === 'professional' || user.role === 'user'
            : user.role === this.roleFilter);
      return Boolean(matchesText && matchesStatus && matchesRole);
    });
  }

  emptyStateKey(): string {
    return this.users.length === 0 ? 'USERS.EMPTY' : 'USERS.NO_RESULTS';
  }

  isOwnAccount(user: UserProfile): boolean {
    return user.uid === this.authService.accountProfile?.uid;
  }

  roleLabel(role: StoredUserRole | null): string {
    return this.translate.instant(
      role ? `USERS.ROLE_${role.toUpperCase()}` : 'USERS.ROLE_UNASSIGNED',
    );
  }

  statusLabel(status: UserStatus): string {
    return this.translate.instant(`USERS.STATUS_${status.toUpperCase()}`);
  }

  saveRole(user: UserProfile): void {
    const role = this.draftRole[user.uid];
    if (!role || role === user.role || this.isOwnAccount(user) || this.updating.has(user.uid)) {
      return;
    }

    this.confirmDialog
      .open({
        titleKey: 'USERS.CONFIRM_ROLE_TITLE',
        messageKey: 'USERS.CONFIRM_ROLE_MESSAGE',
        messageParams: { name: this.userName(user), role: this.roleLabel(role) },
        confirmKey: 'USERS.CONFIRM_CHANGE',
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.performUpdate(
            user,
            this.userService.updateRole(user.uid, role),
            'USERS.ROLE_UPDATED',
          );
        }
      });
  }

  saveStatus(user: UserProfile): void {
    const status = this.draftStatus[user.uid];
    if (
      !status ||
      status === user.status ||
      this.isOwnAccount(user) ||
      this.updating.has(user.uid)
    ) {
      return;
    }

    const role = status === 'approved' && !user.role ? this.draftRole[user.uid] : undefined;
    this.confirmDialog
      .open({
        titleKey: 'USERS.CONFIRM_STATUS_TITLE',
        messageKey: 'USERS.CONFIRM_STATUS_MESSAGE',
        messageParams: { name: this.userName(user), status: this.statusLabel(status) },
        confirmKey: 'USERS.CONFIRM_CHANGE',
        danger: status === 'rejected' || status === 'disabled',
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.performUpdate(
            user,
            this.userService.updateStatus(user.uid, status, role),
            'USERS.STATUS_UPDATED',
          );
        }
      });
  }

  trackByUid(_index: number, user: UserProfile): string {
    return user.uid;
  }

  private loadUsers(): void {
    this.isLoading = true;
    this.hasLoadError = false;
    this.userService.getUsers().subscribe({
      next: (users) => {
        this.users = [...users].sort((left, right) => {
          const priority: Record<UserStatus, number> = {
            pending: 0,
            approved: 1,
            rejected: 2,
            disabled: 3,
          };
          return (
            priority[left.status] - priority[right.status] ||
            this.userName(left).localeCompare(this.userName(right), 'es')
          );
        });
        for (const user of this.users) {
          this.draftRole[user.uid] =
            user.role === 'user' ? 'professional' : (user.role ?? 'professional');
          this.draftStatus[user.uid] = user.status;
        }
        this.applyFilters();
        this.isLoading = false;
      },
      error: () => {
        this.users = [];
        this.filteredUsers = [];
        this.hasLoadError = true;
        this.isLoading = false;
      },
    });
  }

  private performUpdate(
    user: UserProfile,
    request: ReturnType<UserService['updateRole']>,
    successKey: string,
  ): void {
    this.updating.add(user.uid);
    request.subscribe({
      next: (updated) => {
        this.users = this.users.map((item) => (item.uid === updated.uid ? updated : item));
        this.draftRole[updated.uid] =
          updated.role === 'user' ? 'professional' : (updated.role ?? 'professional');
        this.draftStatus[updated.uid] = updated.status;
        this.updating.delete(user.uid);
        this.applyFilters();
        this.toast.show(this.translate.instant(successKey, { name: this.userName(updated) }));
      },
      error: () => {
        this.updating.delete(user.uid);
        this.draftRole[user.uid] =
          user.role === 'user' ? 'professional' : (user.role ?? 'professional');
        this.draftStatus[user.uid] = user.status;
        this.toast.show(this.translate.instant('USERS.UPDATE_ERROR'), 'err');
      },
    });
  }

  private userName(user: UserProfile): string {
    return user.displayName?.trim() || user.email || this.translate.instant('COMMON.UNNAMED_USER');
  }
}
