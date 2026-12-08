import { validateOpeningHours } from './institution-schedule.validators';

describe('validateOpeningHours', () => {
  it('acepta múltiples franjas, días sin atención y franjas contiguas', () => {
    expect(
      validateOpeningHours([
        { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 1, startTime: '12:00', endTime: '16:00' },
        { dayOfWeek: 3, startTime: '09:00', endTime: '13:00' },
      ]),
    ).toBeNull();
    expect(validateOpeningHours([])).toBeNull();
  });

  it('rechaza apertura posterior o igual al cierre', () => {
    expect(
      validateOpeningHours([{ dayOfWeek: 1, startTime: '12:00', endTime: '08:00' }]),
    ).toBe('invalid');
    expect(
      validateOpeningHours([{ dayOfWeek: 1, startTime: '08:00', endTime: '08:00' }]),
    ).toBe('invalid');
  });

  it('rechaza solapamientos aunque las franjas lleguen desordenadas', () => {
    expect(
      validateOpeningHours([
        { dayOfWeek: 2, startTime: '11:00', endTime: '15:00' },
        { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
      ]),
    ).toBe('overlap');
  });
});
