export interface DeliveryFormValues {
  fullName: string;
  email: string;
  phone: string;
  addressLine: string;
  city: string;
  region: string;
  postalCode: string;
}

export type DeliveryFormErrors = Partial<Record<keyof DeliveryFormValues, string>>;

const NAME_PATTERN = /^[\p{L}][\p{L}\s.'-]*$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?\d{7,15}$/;

export const validateDelivery = (values: DeliveryFormValues): DeliveryFormErrors => {
  const errors: DeliveryFormErrors = {};
  const fullName = values.fullName.trim();

  if (fullName.length < 3) {
    errors.fullName = 'Ingresa tu nombre completo';
  } else if (!NAME_PATTERN.test(fullName)) {
    errors.fullName = 'Usa solo letras y espacios';
  }

  if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Ingresa un correo válido';
  }

  if (!PHONE_PATTERN.test(values.phone.replace(/[\s-]/g, ''))) {
    errors.phone = 'Ingresa un teléfono de 7 a 15 dígitos';
  }

  if (values.addressLine.trim().length < 5) {
    errors.addressLine = 'Ingresa la dirección de entrega';
  }

  if (values.city.trim().length < 2) {
    errors.city = 'Ingresa la ciudad';
  }

  if (values.region.trim().length < 2) {
    errors.region = 'Ingresa el departamento';
  }

  if (values.postalCode.trim() && !/^\d{6}$/.test(values.postalCode.trim())) {
    errors.postalCode = 'El código postal tiene 6 dígitos';
  }

  return errors;
};
