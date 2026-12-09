import { HttpErrorResponse } from '@angular/common/http';

import { httpErrorMessageKey } from './http-error-message';

function httpError(status: number, body: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('httpErrorMessageKey', () => {
  it('maps 401 to auth error', () => {
    expect(httpErrorMessageKey(httpError(401), 'generic')).toBe('ERRORS.AUTH');
  });

  it('maps 403 to forbidden or referral permission', () => {
    expect(httpErrorMessageKey(httpError(403), 'generic')).toBe('ERRORS.FORBIDDEN');
    expect(httpErrorMessageKey(httpError(403), 'referral')).toBe('REFERRAL.PERMISSION_ERROR');
  });

  it('maps 409 to version conflict', () => {
    expect(httpErrorMessageKey(httpError(409), 'patient')).toBe('PATIENT.VERSION_CONFLICT');
  });

  it('maps 400 for patient context to save error', () => {
    expect(httpErrorMessageKey(httpError(400), 'patient')).toBe('PATIENT.SAVE_ERROR');
  });

  it('maps 422 through the context-specific fallback', () => {
    expect(httpErrorMessageKey(httpError(422), 'patient')).toBe('PATIENT.LOAD_ERROR');
    expect(httpErrorMessageKey(httpError(422), 'referralCreate')).toBe('REFERRAL.CREATE_ERROR');
  });

  it('falls back to context-specific load errors on network-style failures', () => {
    expect(httpErrorMessageKey(httpError(0), 'items')).toBe('ITEMS.LOAD_ERROR');
    expect(httpErrorMessageKey(httpError(0), 'patient')).toBe('PATIENT.LOAD_ERROR');
    expect(httpErrorMessageKey(httpError(500, ''), 'referralCenters')).toBe(
      'REFERRAL_CENTERS.LOAD_ERROR',
    );
  });

  it('uses generic key for unknown context', () => {
    expect(httpErrorMessageKey(httpError(502), 'generic')).toBe('ERRORS.GENERIC');
  });
});
