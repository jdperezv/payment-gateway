import { Customer } from '../../../../domain/entities/customer';
import { Delivery } from '../../../../domain/entities/delivery';
import { Product } from '../../../../domain/entities/product';
import { Transaction } from '../../../../domain/entities/transaction';
import { CustomerOrmEntity } from './entities/customer.orm-entity';
import { DeliveryOrmEntity } from './entities/delivery.orm-entity';
import { ProductOrmEntity } from './entities/product.orm-entity';
import { TransactionOrmEntity } from './entities/transaction.orm-entity';

export const toProduct = (row: ProductOrmEntity): Product => ({
  id: row.id,
  name: row.name,
  description: row.description,
  priceInCents: row.priceInCents,
  currency: row.currency,
  stock: row.stock,
  imageUrl: row.imageUrl,
});

export const toCustomer = (row: CustomerOrmEntity): Customer => ({
  id: row.id,
  fullName: row.fullName,
  email: row.email,
  phone: row.phone,
});

export const toTransaction = (row: TransactionOrmEntity): Transaction => ({
  id: row.id,
  reference: row.reference,
  productId: row.productId,
  customerId: row.customerId,
  quantity: row.quantity,
  productAmountInCents: row.productAmountInCents,
  baseFeeInCents: row.baseFeeInCents,
  deliveryFeeInCents: row.deliveryFeeInCents,
  totalInCents: row.totalInCents,
  currency: row.currency,
  status: row.status,
  gatewayTransactionId: row.gatewayTransactionId,
  cardBrand: row.cardBrand,
  cardLastFour: row.cardLastFour,
  shippingAddress: row.shippingAddress,
  statusMessage: row.statusMessage,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const toDelivery = (row: DeliveryOrmEntity): Delivery => ({
  id: row.id,
  transactionId: row.transactionId,
  productId: row.productId,
  customerId: row.customerId,
  addressLine: row.addressLine,
  city: row.city,
  region: row.region,
  country: row.country,
  postalCode: row.postalCode,
  status: row.status,
});
