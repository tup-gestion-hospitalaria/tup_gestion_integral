import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-ui-state',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatProgressSpinnerModule, TranslateModule],
  template: `
    @if (loading) {
      <div
        class="ui-state ui-state-loading"
        role="status"
        [attr.aria-label]="loadingLabel | translate"
      >
        <mat-spinner [diameter]="spinnerSize"></mat-spinner>
        @if (loadingKey) {
          <p>{{ loadingKey | translate }}</p>
        }
      </div>
    } @else if (errorKey) {
      <div class="ui-state ui-state-error" role="alert">
        <p>{{ errorKey | translate }}</p>
        @if (retryKey) {
          <button mat-stroked-button type="button" (click)="retry.emit()">
            {{ retryKey | translate }}
          </button>
        }
      </div>
    } @else if (emptyKey && empty) {
      <p class="ui-state ui-state-empty" role="status">{{ emptyKey | translate }}</p>
    } @else {
      <ng-content></ng-content>
    }
  `,
  styleUrl: './ui-state.css',
})
export class UiState {
  @Input({ required: true }) loading = false;
  @Input() errorKey = '';
  @Input() empty = false;
  @Input() emptyKey = '';
  @Input() loadingKey = 'COMMON.LOADING';
  @Input() loadingLabel = 'COMMON.LOADING';
  @Input() spinnerSize = 40;
  @Input() retryKey = '';
  @Output() readonly retry = new EventEmitter<void>();
}
