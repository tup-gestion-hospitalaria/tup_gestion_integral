import { CommonModule } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import {
  licenseDisplayLabel,
  professionalStatusInfo,
  titledFullName,
} from '../core/professional-display';
import { Professional } from '../models/professional';
import { AppToastService } from './app-toast.service';

@Component({
  selector: 'app-professional-identity-block',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatTooltipModule, TranslateModule],
  templateUrl: './professional-identity-block.html',
  styleUrl: './professional-identity-block.css',
})
export class ProfessionalIdentityBlock {
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  professional = input.required<Professional>();
  primarySpecialty = input('—');

  displayName(): string {
    return titledFullName(this.professional());
  }

  licenseLabel(): string {
    return licenseDisplayLabel(this.professional());
  }

  statusLabelKey(): string {
    return professionalStatusInfo(this.professional()).labelKey;
  }

  statusClass(): string {
    return `status-chip--${professionalStatusInfo(this.professional()).status}`;
  }

  hasPhone(): boolean {
    return Boolean(this.professional().phone?.trim());
  }

  hasEmail(): boolean {
    return Boolean(this.professional().email?.trim());
  }

  async copyPhone(event: Event): Promise<void> {
    event.stopPropagation();
    const phone = this.professional().phone?.trim();
    if (!phone) {
      return;
    }
    await this.copyValue(phone, 'PROFESSIONALS.COPY_PHONE_SUCCESS');
  }

  async copyEmail(event: Event): Promise<void> {
    event.stopPropagation();
    const email = this.professional().email?.trim();
    if (!email) {
      return;
    }
    await this.copyValue(email, 'PROFESSIONALS.COPY_EMAIL_SUCCESS');
  }

  private async copyValue(value: string, messageKey: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.toast.show(this.translate.instant(messageKey), 'ok');
    } catch {
      this.toast.show(this.translate.instant('PROFESSIONALS.COPY_ERROR'), 'err');
    }
  }
}
