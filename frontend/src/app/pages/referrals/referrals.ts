import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { httpErrorMessageKey } from '../../core/http-error-message';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Patient } from '../../models/patient';
import { Referral, ReferralPriority, ReferralStatus } from '../../models/referral';
import { PatientService } from '../../services/patient.service';
import { ReferralService } from '../../services/referral.service';
import { AppToastService } from '../../shared/app-toast.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-referrals',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslateModule,
    UiState,
  ],
  templateUrl: './referrals.html',
  styleUrl: './referrals.css',
})
export class Referrals implements OnInit {
  private readonly referralService = inject(ReferralService);
  private readonly patientService = inject(PatientService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  referrals: Referral[] = [];
  patients: Patient[] = [];
  isLoading = true;
  errorMessageKey = '';

  status: 'all' | ReferralStatus = 'all';
  patientId = '';
  priority: 'all' | ReferralPriority = 'all';
  fromDate = '';
  toDate = '';

  ngOnInit(): void {
    this.patientService.getPatients({ page: 1, limit: 100, active: true }).subscribe({
      next: (page) => (this.patients = page.items),
      error: () => (this.patients = []),
    });
    this.load();
  }

  load(): void {
    this.isLoading = true;
    this.errorMessageKey = '';
    this.referralService
      .list({
        ...(this.status !== 'all' ? { status: this.status } : {}),
        ...(this.patientId ? { patientId: this.patientId } : {}),
        ...(this.priority !== 'all' ? { priority: this.priority } : {}),
        ...(this.fromDate ? { fromDate: this.fromDate } : {}),
        ...(this.toDate ? { toDate: this.toDate } : {}),
      })
      .subscribe({
        next: (referrals) => {
          this.referrals = referrals;
          this.isLoading = false;
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessageKey = httpErrorMessageKey(error, 'referrals');
          this.isLoading = false;
        },
      });
  }

  patientName(patientId: string): string {
    const patient = this.patients.find((item) => item.id === patientId);
    return patient
      ? patientDisplayName(patient.fullName, patient.lastName)
      : this.translate.instant('COMMON.USER_FALLBACK');
  }

  statusLabel(status: ReferralStatus): string {
    const keys: Record<ReferralStatus, string> = {
      draft: 'REFERRAL.STATUS_DRAFT',
      submitted: 'REFERRAL.STATUS_SUBMITTED',
      accepted: 'REFERRAL.STATUS_ACCEPTED',
      rejected: 'REFERRAL.STATUS_REJECTED',
      completed: 'REFERRAL.STATUS_COMPLETED',
      cancelled: 'REFERRAL.STATUS_CANCELLED',
    };
    return this.translate.instant(keys[status]);
  }

  priorityLabel(priority: ReferralPriority): string {
    const keys: Record<ReferralPriority, string> = {
      low: 'REFERRAL.PRIORITY_LOW',
      normal: 'REFERRAL.PRIORITY_NORMAL',
      high: 'REFERRAL.PRIORITY_HIGH',
      urgent: 'REFERRAL.PRIORITY_URGENT',
    };
    return this.translate.instant(keys[priority]);
  }

  deleteDraft(referral: Referral): void {
    if (referral.status !== 'draft') {
      return;
    }

    this.confirmDialog
      .open({
        titleKey: 'REFERRALS.DELETE_TITLE',
        messageKey: 'REFERRALS.DELETE_MESSAGE',
        messageParams: { destination: referral.destination.name },
        confirmKey: 'REFERRALS.DELETE_CONFIRM',
        cancelKey: 'COMMON.CANCEL',
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        this.referralService.deleteDraft(referral.id).subscribe({
          next: () => {
            this.referrals = this.referrals.filter((item) => item.id !== referral.id);
            this.toast.show(this.translate.instant('REFERRALS.DELETE_SUCCESS'), 'ok');
          },
          error: () => this.toast.show(this.translate.instant('REFERRALS.DELETE_ERROR'), 'err'),
        });
      });
  }
}
