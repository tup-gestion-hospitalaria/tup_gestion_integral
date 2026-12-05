import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';

import { RegisterDialog } from './register-dialog';

describe('RegisterDialog accessibility', () => {
  it('asocia labels y permite enviar el alta mediante el formulario', async () => {
    const close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [RegisterDialog],
      providers: [provideTranslateService(), { provide: MatDialogRef, useValue: { close } }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RegisterDialog);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const form = element.querySelector('form');
    const controls = [...element.querySelectorAll<HTMLInputElement>('input')];

    expect(form).not.toBeNull();
    expect(controls).toHaveLength(5);
    for (const control of controls) {
      expect(control.labels?.length).toBe(1);
    }

    const component = fixture.componentInstance;
    component.displayName = 'Ana Pérez';
    component.email = 'ana@example.com';
    component.password = 'secret1';
    component.confirmPassword = 'secret1';
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(close).toHaveBeenCalledWith({
      email: 'ana@example.com',
      password: 'secret1',
      displayName: 'Ana Pérez',
      photoURL: '',
    });
  });
});
