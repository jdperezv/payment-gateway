import type { CardBrand } from '../types';

export const onlyDigits = (value: string): string => value.replace(/\D/g, '');

/** Algoritmo de Luhn (mod 10). */
export const passesLuhn = (cardNumber: string): boolean => {
  const digits = onlyDigits(cardNumber);
  if (digits.length === 0 || digits !== cardNumber.replace(/[\s-]/g, '')) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
};

/**
 * Detecta la franquicia por el prefijo (IIN):
 * - Visa: empieza por 4
 * - MasterCard: 51–55 o 2221–2720
 */
export const detectCardBrand = (cardNumber: string): CardBrand => {
  const digits = onlyDigits(cardNumber);
  if (/^4/.test(digits)) {
    return 'VISA';
  }
  const firstTwo = Number(digits.slice(0, 2));
  if (digits.length >= 2 && firstTwo >= 51 && firstTwo <= 55) {
    return 'MASTERCARD';
  }
  const firstFour = Number(digits.slice(0, 4));
  if (digits.length >= 4 && firstFour >= 2221 && firstFour <= 2720) {
    return 'MASTERCARD';
  }
  return 'UNKNOWN';
};

const CARD_LENGTHS: Record<CardBrand, number[]> = {
  VISA: [13, 16, 19],
  MASTERCARD: [16],
  UNKNOWN: [],
};

export const MAX_CARD_DIGITS = 19;

/** Agrupa de a 4 dígitos: "4242424242424242" → "4242 4242 4242 4242". */
export const formatCardNumber = (value: string): string =>
  onlyDigits(value)
    .slice(0, MAX_CARD_DIGITS)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** "0828" o "08/28" → "08/28" mientras se escribe. */
export const formatExpiry = (value: string): string => {
  const digits = onlyDigits(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
};

export const parseExpiry = (
  value: string,
): { expMonth: string; expYear: string } | null => {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  return match ? { expMonth: match[1], expYear: match[2] } : null;
};

/** La tarjeta es válida hasta el último día del mes de vencimiento. */
export const isExpiryValid = (
  expMonth: string,
  expYear: string,
  now: Date = new Date(),
): boolean => {
  const month = Number(expMonth);
  const year = 2000 + Number(expYear);
  if (!/^\d{2}$/.test(expMonth) || !/^\d{2}$/.test(expYear)) {
    return false;
  }
  if (month < 1 || month > 12) {
    return false;
  }
  return now < new Date(year, month, 1);
};

export const isCvcValid = (cvc: string): boolean => /^\d{3,4}$/.test(cvc);

export interface CardFormValues {
  number: string;
  cardHolder: string;
  expiry: string;
  cvc: string;
}

export type CardFormErrors = Partial<Record<keyof CardFormValues, string>>;

export const validateCard = (
  values: CardFormValues,
  now: Date = new Date(),
): CardFormErrors => {
  const errors: CardFormErrors = {};
  const digits = onlyDigits(values.number);
  const brand = detectCardBrand(digits);

  if (!digits) {
    errors.number = 'Ingresa el número de la tarjeta';
  } else if (brand === 'UNKNOWN') {
    errors.number = 'Solo aceptamos tarjetas Visa o MasterCard';
  } else if (!CARD_LENGTHS[brand].includes(digits.length) || !passesLuhn(digits)) {
    errors.number = 'El número de la tarjeta no es válido';
  }

  const holder = values.cardHolder.trim();
  if (holder.length < 3) {
    errors.cardHolder = 'Ingresa el nombre como aparece en la tarjeta';
  } else if (!/^[\p{L}][\p{L}\s.'-]*$/u.test(holder)) {
    errors.cardHolder = 'Usa solo letras y espacios';
  }

  const expiry = parseExpiry(values.expiry);
  if (!expiry) {
    errors.expiry = 'Usa el formato MM/AA';
  } else if (!isExpiryValid(expiry.expMonth, expiry.expYear, now)) {
    errors.expiry = 'La tarjeta está vencida o la fecha no es válida';
  }

  if (!isCvcValid(values.cvc)) {
    errors.cvc = 'El CVC tiene 3 o 4 dígitos';
  }

  return errors;
};
