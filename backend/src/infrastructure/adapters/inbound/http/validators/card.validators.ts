import {
  ValidationArguments,
  ValidationOptions,
  registerDecorator,
} from 'class-validator';

/** Algoritmo de Luhn (mod 10) para validar la estructura de un número de tarjeta. */
export const passesLuhn = (cardNumber: string): boolean => {
  if (!/^\d+$/.test(cardNumber)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = cardNumber.length - 1; i >= 0; i--) {
    let digit = Number(cardNumber[i]);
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

/** true si el mes/año (MM, YY) aún no ha vencido. La tarjeta vale hasta el último día del mes. */
export const isNotExpired = (
  expMonth: string,
  expYear: string,
  now: Date = new Date(),
): boolean => {
  const month = Number(expMonth);
  const year = 2000 + Number(expYear);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return false;
  }
  const firstDayAfterExpiry = new Date(Date.UTC(year, month, 1));
  return now.getTime() < firstDayAfterExpiry.getTime();
};

export function IsLuhnValid(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isLuhnValid',
      target: target.constructor,
      propertyName,
      options: { message: 'card number is invalid', ...options },
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && passesLuhn(value),
      },
    });
}

/** Se aplica sobre expYear y lee expMonth del mismo objeto. */
export function IsNotExpiredCard(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isNotExpiredCard',
      target: target.constructor,
      propertyName,
      options: { message: 'card is expired', ...options },
      validator: {
        validate: (value: unknown, args: ValidationArguments) => {
          const { expMonth } = args.object as { expMonth?: unknown };
          return (
            typeof value === 'string' &&
            typeof expMonth === 'string' &&
            isNotExpired(expMonth, value)
          );
        },
      },
    });
}
