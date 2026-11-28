import {
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  isCvcValid,
  isExpiryValid,
  onlyDigits,
  parseExpiry,
  passesLuhn,
  validateCard,
} from './cardValidator';

describe('passesLuhn', () => {
  it.each([
    '4242424242424242',
    '4111111111111111',
    '5555555555554444',
    '2223003122003222',
    '4242 4242 4242 4242',
  ])('accepts valid number %s', (number) => {
    expect(passesLuhn(number)).toBe(true);
  });

  it.each(['4242424242424241', '1234567890123456', '', '4242a42424242424'])(
    'rejects invalid number %p',
    (number) => {
      expect(passesLuhn(number)).toBe(false);
    },
  );
});

describe('detectCardBrand', () => {
  it.each([
    ['4', 'VISA'],
    ['4242424242424242', 'VISA'],
    ['51', 'MASTERCARD'],
    ['5555 5555 5555 4444', 'MASTERCARD'],
    ['2221', 'MASTERCARD'],
    ['2720', 'MASTERCARD'],
    ['2223003122003222', 'MASTERCARD'],
    ['50', 'UNKNOWN'],
    ['56', 'UNKNOWN'],
    ['2220', 'UNKNOWN'],
    ['2721', 'UNKNOWN'],
    ['5', 'UNKNOWN'],
    ['222', 'UNKNOWN'],
    ['378282246310005', 'UNKNOWN'],
    ['', 'UNKNOWN'],
  ])('detects %p as %s', (number, brand) => {
    expect(detectCardBrand(number)).toBe(brand);
  });
});

describe('formatters', () => {
  it('keeps only digits', () => {
    expect(onlyDigits('42 42-ab')).toBe('4242');
  });

  it('groups the card number in blocks of 4 and caps at 19 digits', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('42424')).toBe('4242 4');
    expect(formatCardNumber('1'.repeat(25)).replace(/\s/g, '')).toHaveLength(19);
  });

  it('formats the expiry as MM/YY while typing', () => {
    expect(formatExpiry('0')).toBe('0');
    expect(formatExpiry('08')).toBe('08');
    expect(formatExpiry('082')).toBe('08/2');
    expect(formatExpiry('08/289')).toBe('08/28');
  });

  it('parses MM/YY', () => {
    expect(parseExpiry('08/28')).toEqual({ expMonth: '08', expYear: '28' });
    expect(parseExpiry('8/28')).toBeNull();
  });
});

describe('isExpiryValid', () => {
  const now = new Date(2026, 10, 15); // 15 nov 2026

  it('accepts the current month and future dates', () => {
    expect(isExpiryValid('11', '26', now)).toBe(true);
    expect(isExpiryValid('01', '30', now)).toBe(true);
  });

  it('rejects past dates and invalid months', () => {
    expect(isExpiryValid('10', '26', now)).toBe(false);
    expect(isExpiryValid('13', '30', now)).toBe(false);
    expect(isExpiryValid('00', '30', now)).toBe(false);
    expect(isExpiryValid('1', '30', now)).toBe(false);
  });

  it('uses the current date by default', () => {
    expect(isExpiryValid('12', '99')).toBe(true);
  });
});

describe('isCvcValid', () => {
  it.each([
    ['123', true],
    ['1234', true],
    ['12', false],
    ['12345', false],
    ['12a', false],
  ])('isCvcValid(%s) = %s', (cvc, expected) => {
    expect(isCvcValid(cvc)).toBe(expected);
  });
});

describe('validateCard', () => {
  const now = new Date(2026, 0, 1);
  const valid = {
    number: '4242 4242 4242 4242',
    cardHolder: 'Ana Gómez',
    expiry: '08/28',
    cvc: '123',
  };

  it('returns no errors for a valid card', () => {
    expect(validateCard(valid, now)).toEqual({});
  });

  it('requires the card number', () => {
    expect(validateCard({ ...valid, number: '' }, now).number).toMatch(/Ingresa/);
  });

  it('only accepts Visa or MasterCard', () => {
    expect(validateCard({ ...valid, number: '378282246310005' }, now).number).toMatch(
      /Visa o MasterCard/,
    );
  });

  it('rejects numbers that fail Luhn or have the wrong length', () => {
    expect(validateCard({ ...valid, number: '4242424242424241' }, now).number).toMatch(
      /no es válido/,
    );
    expect(validateCard({ ...valid, number: '424242424242' }, now).number).toMatch(
      /no es válido/,
    );
  });

  it('validates holder, expiry and CVC', () => {
    const errors = validateCard(
      { number: valid.number, cardHolder: 'A', expiry: '13/20', cvc: '1' },
      now,
    );
    expect(errors.cardHolder).toBeDefined();
    expect(errors.expiry).toMatch(/vencida/);
    expect(errors.cvc).toBeDefined();
  });

  it('rejects holders with digits and malformed expiry', () => {
    const errors = validateCard({ ...valid, cardHolder: 'Ana 123', expiry: '0828' }, now);
    expect(errors.cardHolder).toMatch(/solo letras/);
    expect(errors.expiry).toMatch(/MM\/AA/);
  });
});
