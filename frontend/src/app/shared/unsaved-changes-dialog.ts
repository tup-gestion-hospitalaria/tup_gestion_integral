import { Component, inject } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslateModule } from '@ngx-translate/core';

export type UnsavedChangesDialogResult = 'save' | 'discard' | 'cancel';

export interface UnsavedChangesDialogData {
  titleKey: string;
  messageKey: string;
  saveKey?: string;
  discardKey?: string;
  cancelKey?: string;
}

@Component({
  selector: 'app-unsaved-changes-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, TranslateModule, A11yModule],
  templateUrl: './unsaved-changes-dialog.html',
  styleUrl: './unsaved-changes-dialog.css',
})
export class UnsavedChangesDialog {
  readonly data = inject<UnsavedChangesDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<UnsavedChangesDialog, UnsavedChangesDialogResult>,
  );

  cancel(): void {
    this.dialogRef.close('cancel');
  }

  discard(): void {
    this.dialogRef.close('discard');
  }

  save(): void {
    this.dialogRef.close('save');
  }
}
