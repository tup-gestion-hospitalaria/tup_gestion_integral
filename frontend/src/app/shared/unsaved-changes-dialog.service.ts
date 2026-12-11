import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { map, Observable } from 'rxjs';

import {
  UnsavedChangesDialog,
  UnsavedChangesDialogData,
  UnsavedChangesDialogResult,
} from './unsaved-changes-dialog';

@Injectable({ providedIn: 'root' })
export class UnsavedChangesDialogService {
  private readonly dialog = inject(MatDialog);

  open(data?: Partial<UnsavedChangesDialogData>): Observable<UnsavedChangesDialogResult> {
    const resolved: UnsavedChangesDialogData = {
      titleKey: data?.titleKey ?? 'COMMON.UNSAVED_CHANGES_TITLE',
      messageKey: data?.messageKey ?? 'COMMON.UNSAVED_CHANGES_MESSAGE',
      saveKey: data?.saveKey,
      discardKey: data?.discardKey,
      cancelKey: data?.cancelKey,
    };

    return this.dialog
      .open(UnsavedChangesDialog, {
        width: 'min(28rem, calc(100vw - 1.5rem))',
        maxWidth: 'calc(100vw - 1rem)',
        role: 'alertdialog',
        ariaLabelledBy: 'unsaved-changes-dialog-title',
        ariaDescribedBy: 'unsaved-changes-dialog-message',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
        disableClose: true,
        data: resolved,
      })
      .afterClosed()
      .pipe(map((value) => value ?? 'cancel'));
  }
}
