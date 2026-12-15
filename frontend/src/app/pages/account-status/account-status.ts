import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { AuthService } from '../../services/auth.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';

@Component({
  selector: 'app-account-status',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    RouterLink,
    TranslateModule,
  ],
  templateUrl: './account-status.html',
  styleUrl: './account-status.css',
})
export class AccountStatus {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  checking = false;
  messageKey = '';
  messageParams: Record<string, number> = {};

  get status(): UserStatusView {
    if (this.authService.accountProfileError || !this.authService.accountProfile) {
      return 'unavailable';
    }
    return this.authService.accountProfile.status;
  }

  get statusTitleKey(): string {
    switch (this.status) {
      case 'rejected':
        return 'ACCOUNT_STATUS.TITLE_REJECTED';
      case 'disabled':
        return 'ACCOUNT_STATUS.TITLE_DISABLED';
      case 'approved':
        return 'ACCOUNT_STATUS.TITLE_APPROVED';
      case 'unavailable':
        return 'ACCOUNT_STATUS.TITLE_UNAVAILABLE';
      case 'pending':
      default:
        return 'ACCOUNT_STATUS.TITLE_PENDING';
    }
  }

  get statusDescriptionKey(): string {
    switch (this.status) {
      case 'rejected':
        return 'ACCOUNT_STATUS.DESC_REJECTED';
      case 'disabled':
        return 'ACCOUNT_STATUS.DESC_DISABLED';
      case 'approved':
        return 'ACCOUNT_STATUS.DESC_APPROVED';
      case 'unavailable':
        return 'ACCOUNT_STATUS.DESC_UNAVAILABLE';
      case 'pending':
      default:
        return 'ACCOUNT_STATUS.DESC_PENDING';
    }
  }

  roleLabel(): string {
    const role = this.authService.accountProfile?.role;
    return this.translate.instant(
      role ? `ACCOUNT_STATUS.ROLE_${role.toUpperCase()}` : 'ACCOUNT_STATUS.ROLE_UNASSIGNED',
    );
  }

  async checkStatus(): Promise<void> {
    this.checking = true;
    this.messageKey = '';
    this.messageParams = {};

    try {
      const profile = await this.authService.refreshAccountProfile();
      if (profile?.status === 'approved') {
        await this.router.navigate(['/items']);
      } else if (profile?.status === 'pending') {
        this.messageKey = 'ACCOUNT_STATUS.STILL_PENDING';
      }
    } catch {
      const retryAfterSeconds = this.authService.accountProfileError?.retryAfterSeconds;
      if (
        this.authService.accountProfileError?.kind === 'rate-limited' &&
        retryAfterSeconds !== null &&
        retryAfterSeconds !== undefined
      ) {
        this.messageKey = 'ACCOUNT_STATUS.CHECK_RATE_LIMITED';
        this.messageParams = { seconds: retryAfterSeconds };
      } else {
        this.messageKey = 'ACCOUNT_STATUS.CHECK_ERROR';
      }
    } finally {
      this.checking = false;
    }
  }

  logout(): void {
    this.confirmDialog.confirmLogout().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      void this.authService.logout().then(() => this.router.navigate(['/login']));
    });
  }
}

type UserStatusView = 'pending' | 'approved' | 'rejected' | 'disabled' | 'unavailable';
