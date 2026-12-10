import { CanDeactivateFn } from '@angular/router';

import { HasUnsavedChanges } from '../has-unsaved-changes';

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  component.canDeactivate();
