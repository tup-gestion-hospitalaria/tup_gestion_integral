import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { Institution } from '../../models/institution';
import { InstitutionService } from '../../services/institution.service';
import { UserService } from '../../services/user.service';
import { AppToastService } from '../../shared/app-toast.service';
import { InstitutionPage } from './institution';

describe('InstitutionPage', () => {
  const institution: Institution = {
    id: 'inst-a',
    name: 'Hospital Central',
    address: 'Calle 12 345',
    phone: '+54 221 555-0101',
    email: 'contacto@hospital.example',
    active: true,
    openingHours: [{ dayOfWeek: 1, startTime: '08:00', endTime: '18:00' }],
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'system',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'system',
  };

  let getMyInstitution: ReturnType<typeof vi.fn>;
  let patchMyInstitution: ReturnType<typeof vi.fn>;
  let show: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getMyInstitution = vi.fn().mockReturnValue(of(institution));
    patchMyInstitution = vi.fn().mockReturnValue(of(institution));
    show = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: UserService,
          useValue: {
            getMe: () =>
              of({ role: 'admin', institutionId: 'inst-a', status: 'approved', active: true }),
          },
        },
        {
          provide: InstitutionService,
          useValue: { getMyInstitution, patchMyInstitution },
        },
        { provide: AppToastService, useValue: { show } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
  });

  it('carga, recarga y normaliza el formulario reactivo', () => {
    const reloaded = { ...institution, address: 'Diagonal 80 999' };
    getMyInstitution.mockReturnValueOnce(of(institution)).mockReturnValueOnce(of(reloaded));
    const component = TestBed.runInInjectionContext(() => new InstitutionPage());

    component.ngOnInit();
    expect(component.form.getRawValue().email).toBe('contacto@hospital.example');

    component.loadInstitution();
    expect(component.form.getRawValue().address).toBe('Diagonal 80 999');
    expect(component.errorMessage).toBe('');
  });

  it('guarda datos y horarios válidos y refleja la respuesta persistida', () => {
    const saved = { ...institution, email: 'nuevo@hospital.example' };
    patchMyInstitution.mockReturnValue(of(saved));
    const component = TestBed.runInInjectionContext(() => new InstitutionPage());
    component.ngOnInit();
    component.form.patchValue({ email: 'NUEVO@HOSPITAL.EXAMPLE' });

    component.save();

    expect(patchMyInstitution).toHaveBeenCalledWith({
      name: 'Hospital Central',
      address: 'Calle 12 345',
      phone: '+54 221 555-0101',
      email: 'NUEVO@HOSPITAL.EXAMPLE',
      openingHours: institution.openingHours,
    });
    expect(component.form.controls.email.value).toBe('nuevo@hospital.example');
    expect(show).toHaveBeenCalledWith('INSTITUTION.SAVE_SUCCESS', 'ok');
  });

  it('bloquea formularios u horarios inválidos antes de enviar', () => {
    const component = TestBed.runInInjectionContext(() => new InstitutionPage());
    component.ngOnInit();
    component.form.patchValue({ email: 'invalido' });
    component.save();
    expect(patchMyInstitution).not.toHaveBeenCalled();

    component.form.patchValue({ email: 'valido@example.com' });
    component.onOpeningHoursChange([
      { dayOfWeek: 1, startTime: '12:00', endTime: '08:00' },
    ]);
    component.save();
    expect(patchMyInstitution).not.toHaveBeenCalled();
  });

  it('expone errores de carga y guardado sin perder el formulario', () => {
    getMyInstitution.mockReturnValue(throwError(() => ({ status: 500 })));
    patchMyInstitution.mockReturnValue(throwError(() => ({ status: 500 })));
    const component = TestBed.runInInjectionContext(() => new InstitutionPage());
    component.ngOnInit();
    expect(component.errorMessage).toBeTruthy();

    getMyInstitution.mockReturnValue(of(institution));
    component.loadInstitution();
    component.save();
    expect(component.isSaving).toBe(false);
    expect(show).toHaveBeenCalledWith(expect.any(String), 'err');
  });
});
