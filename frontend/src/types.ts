export interface Product {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  currency: string;
  stock: number;
  imageUrl: string | null;
}

export interface Fees {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
}

export interface CustomerInfo {
  fullName: string;
  email: string;
  phone: string;
}

export interface ShippingAddress {
  addressLine: string;
  city: string;
  region: string;
  country: 'CO';
  postalCode?: string;
}

export type CardBrand = 'VISA' | 'MASTERCARD' | 'UNKNOWN';

/** Datos de tarjeta que SÍ se pueden persistir: nunca el número completo ni el CVC. */
export interface CardSummary {
  brand: CardBrand;
  lastFour: string;
  cardHolder: string;
  expMonth: string;
  expYear: string;
}

/** Datos sensibles: solo en memoria, jamás en localStorage. */
export interface CardSecrets {
  number: string;
  cvc: string;
}

export type TransactionStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'DECLINED'
  | 'VOIDED'
  | 'ERROR';

export interface Transaction {
  id: string;
  reference: string;
  productId: string;
  quantity: number;
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
  status: TransactionStatus;
  cardBrand: string | null;
  cardLastFour: string | null;
  statusMessage: string | null;
  shippingAddress: ShippingAddress;
  createdAt: string;
  updatedAt: string;
}
