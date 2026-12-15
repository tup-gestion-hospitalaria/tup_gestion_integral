import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    RouterLink,
    TranslateModule,
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.css',
})
export class Settings implements OnInit {
  readonly version = '1.0.0';
  readonly userAgent = navigator.userAgent;

  readonly authService = inject(AuthService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly userService = inject(UserService);
  private readonly toast = inject(AppToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);

  isSaving = false;
  saveError = '';

  readonly profileForm = this.formBuilder.nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    photoUrl: ['', [Validators.pattern(/^\s*https?:\/\/\S+\s*$/i), Validators.maxLength(2048)]],
  });

  ngOnInit(): void {
    const profile = this.authService.accountProfile;
    const user = this.authService.user;
    this.profileForm.reset({
      displayName: profile?.displayName ?? user?.displayName ?? '',
      photoUrl: profile?.photoUrl ?? user?.photoURL ?? '',
    });
  }

  get profileName(): string {
    return (
      this.authService.accountProfile?.displayName ??
      this.authService.user?.displayName ??
      this.translate.instant('COMMON.UNNAMED_USER')
    );
  }

  get profilePhoto(): string {
    const candidate = this.profileForm.controls.photoUrl.valid
      ? this.profileForm.controls.photoUrl.value.trim()
      : '';
    return (
      candidate ||
      this.authService.accountProfile?.photoUrl ||
      this.authService.user?.photoURL ||
      '/foto-perfil.png'
    );
  }

  get accountStatusLabel(): string {
    if (this.authService.accountProfileError || !this.authService.accountProfile) {
      return this.translate.instant('SETTINGS.STATUS_UNAVAILABLE');
    }
    return this.translate.instant(
      `SETTINGS.STATUS_${this.authService.accountProfile.status.toUpperCase()}`,
    );
  }

  get accountRoleLabel(): string {
    const role = this.authService.accountProfile?.role;
    return this.translate.instant(
      role ? `SETTINGS.ROLE_${role.toUpperCase()}` : 'SETTINGS.ROLE_UNASSIGNED',
    );
  }

  get statusNotice(): { textKey: string; type: 'warning' | 'error' } | null {
    const status = this.authService.accountProfile?.status;
    if (!status || status === 'approved') {
      return null;
    }
    return {
      textKey: `SETTINGS.NOTICE_${status.toUpperCase()}`,
      type: status === 'pending' ? 'warning' : 'error',
    };
  }

  saveProfile(): void {
    this.saveError = '';
    if (this.profileForm.invalid || this.isSaving) {
      this.profileForm.markAllAsTouched();
      this.focusFirstInvalidField();
      return;
    }

    const value = this.profileForm.getRawValue();
    this.isSaving = true;
    this.userService
      .updateMe({
        displayName: value.displayName.trim(),
        photoUrl: value.photoUrl.trim() || null,
      })
      .subscribe({
        next: (profile) => {
          this.profileForm.reset({
            displayName: profile.displayName ?? '',
            photoUrl: profile.photoUrl ?? '',
          });
          this.isSaving = false;
          this.toast.show(this.translate.instant('SETTINGS.PROFILE_SAVE_SUCCESS'));
        },
        error: () => {
          this.isSaving = false;
          this.saveError = 'SETTINGS.PROFILE_SAVE_ERROR';
          this.toast.show(this.translate.instant(this.saveError), 'err');
        },
      });
  }

  logout(): void {
    this.confirmDialog.confirmLogout().subscribe((confirmed) => {
      if (confirmed) {
        void this.authService.logout();
      }
    });
  }

  private focusFirstInvalidField(): void {
    const invalidControl = Object.entries(this.profileForm.controls).find(
      ([, control]) => control.invalid,
    );
    if (invalidControl) {
      document.getElementById(invalidControl[0])?.focus();
    }
  }
}
