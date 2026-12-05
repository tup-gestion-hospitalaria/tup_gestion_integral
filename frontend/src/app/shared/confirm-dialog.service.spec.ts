import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { ConfirmDialog } from './confirm-dialog';
import { ConfirmDialogService } from './confirm-dialog.service';

describe('ConfirmDialogService accessibility', () => {
  it('configura alertdialog, foco inicial y restauración de foco', () => {
    const open = vi.fn().mockReturnValue({ afterClosed: () => of(false) });
    TestBed.configureTestingModule({
      providers: [ConfirmDialogService, { provide: MatDialog, useValue: { open } }],
    });

    const service = TestBed.inject(ConfirmDialogService);
    service
      .open({ titleKey: 'TITLE', messageKey: 'MESSAGE' })
      .subscribe((confirmed) => expect(confirmed).toBe(false));

    expect(open).toHaveBeenCalledWith(
      ConfirmDialog,
      expect.objectContaining({
        role: 'alertdialog',
        ariaLabelledBy: 'confirm-dialog-title',
        ariaDescribedBy: 'confirm-dialog-message',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
      }),
    );
  });
});
