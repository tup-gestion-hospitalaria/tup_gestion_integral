import { CommonModule } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { patientDisplayName } from '../core/validators/patient-validators';
import { Patient } from '../models/patient';
import { AppToastService } from './app-toast.service';

@Component({
  selector: 'app-patient-identity-block',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatTooltipModule, TranslateModule],
  templateUrl: './patient-identity-block.html',
  styleUrl: './patient-identity-block.css',
})
export class PatientIdentityBlock {
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  patient = input.required<Patient>();
  showBookTurn = input(false);

  scheduleTurn = output<Patient>();

  displayName(): string {
    const p = this.patient();
    return patientDisplayName(p.fullName, p.lastName);
  }

  statusLabelKey(): string {
    return this.patient().active ? 'ITEMS.CARD_STATUS_ACTIVE' : 'ITEMS.CARD_STATUS_INACTIVE';
  }

  statusClass(): string {
    return this.patient().active ? 'status-chip--active' : 'status-chip--inactive';
  }

  locationLabel(): string {
    const { city, country } = this.patient();
    return [city, country].filter(Boolean).join(', ') || '—';
  }

  documentLabel(): string {
    return this.patient().documentNumber?.trim() || '—';
  }

  hasPhone(): boolean {
    return Boolean(this.patient().phone?.trim());
  }

  hasEmail(): boolean {
    return Boolean(this.patient().email?.trim());
  }

  async copyPhone(event: Event): Promise<void> {
    event.stopPropagation();
    const phone = this.patient().phone?.trim();
    if (!phone) {
      return;
    }
    await this.copyValue(phone, 'PROFESSIONALS.COPY_PHONE_SUCCESS');
  }

  onScheduleTurn(event: Event): void {
    event.stopPropagation();
    if (!this.patient().active) {
      return;
    }
    this.scheduleTurn.emit(this.patient());
  }

  async copyEmail(event: Event): Promise<void> {
    event.stopPropagation();
    const email = this.patient().email?.trim();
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
