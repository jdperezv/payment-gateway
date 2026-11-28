import { validateDelivery, type DeliveryFormValues } from './formValidators';
import { formatMoney } from './money';

const valid: DeliveryFormValues = {
  fullName: 'Ana Gómez',
  email: 'ana@example.com',
  phone: '+57 300 123 4567',
  addressLine: 'Calle 123 # 45-67',
  city: 'Bogotá',
  region: 'Cundinamarca',
  postalCode: '',
};

describe('validateDelivery', () => {
  it('accepts valid data with an optional postal code', () => {
    expect(validateDelivery(valid)).toEqual({});
    expect(validateDelivery({ ...valid, postalCode: '110111' })).toEqual({});
  });

  it('flags every invalid field', () => {
    const errors = validateDelivery({
      fullName: 'A',
      email: 'nope',
      phone: '12',
      addressLine: 'x',
      city: '',
      region: '',
      postalCode: '12',
    });
    expect(Object.keys(errors).sort()).toEqual(
      ['addressLine', 'city', 'email', 'fullName', 'phone', 'postalCode', 'region'].sort(),
    );
  });

  it('rejects names with digits', () => {
    expect(validateDelivery({ ...valid, fullName: 'Ana 2' }).fullName).toMatch(/solo letras/);
  });
});

describe('formatMoney', () => {
  it('formats cents as Colombian pesos without decimals', () => {
    expect(formatMoney(24_990_000).replace(/\s/g, ' ')).toBe('$ 249.900');
  });

  it('reuses formatters and supports other currencies', () => {
    expect(formatMoney(100, 'USD')).toContain('1');
    expect(formatMoney(200, 'USD')).toContain('2');
  });
});
