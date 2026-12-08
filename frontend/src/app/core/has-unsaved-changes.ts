import { Observable } from 'rxjs';

/**
 * Formularios que deben confirmar antes de abandonar la ruta.
 *
 * Uso actual: solo `ProfessionalFormPage` + `unsavedChangesGuard`.
 * Recordatorio y checklist para otras pantallas: `frontend/docs/unsaved-changes.md`.
 */
export interface HasUnsavedChanges {
  canDeactivate(): boolean | Observable<boolean>;
}
