import { Transaction } from './transaction';

export type DeliveryStatus = 'ASSIGNED' | 'SHIPPED' | 'DELIVERED';

export interface Delivery {
  readonly id: string;
  readonly transactionId: string;
  readonly productId: string;
  readonly customerId: string;
  readonly addressLine: string;
  readonly city: string;
  readonly region: string;
  readonly country: string;
  readonly postalCode: string | null;
  readonly status: DeliveryStatus;
}

export type NewDelivery = Omit<Delivery, 'id'>;

/** Una entrega se asigna a partir de una transacción aprobada. */
export const deliveryFromTransaction = (
  transaction: Transaction,
): NewDelivery => ({
  transactionId: transaction.id,
  productId: transaction.productId,
  customerId: transaction.customerId,
  addressLine: transaction.shippingAddress.addressLine,
  city: transaction.shippingAddress.city,
  region: transaction.shippingAddress.region,
  country: transaction.shippingAddress.country,
  postalCode: transaction.shippingAddress.postalCode ?? null,
  status: 'ASSIGNED',
});
