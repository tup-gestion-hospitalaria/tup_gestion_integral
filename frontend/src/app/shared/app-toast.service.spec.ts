import { TestBed } from '@angular/core/testing';

import { AppToastService } from './app-toast.service';

describe('AppToastService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('publica el mensaje y lo oculta al vencer la duración', () => {
    const service = TestBed.inject(AppToastService);
    service.show('Guardado', 'ok', 500);

    expect(service.state()).toEqual({ message: 'Guardado', type: 'ok' });
    vi.advanceTimersByTime(499);
    expect(service.state()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(service.state()).toBeNull();
  });

  it('reemplaza el temporizador anterior y permite descartar manualmente', () => {
    const service = TestBed.inject(AppToastService);
    service.show('Primero', 'ok', 100);
    service.show('Segundo', 'err', 1_000);

    vi.advanceTimersByTime(100);
    expect(service.state()).toEqual({ message: 'Segundo', type: 'err' });
    service.dismiss();
    expect(service.state()).toBeNull();
  });
});
