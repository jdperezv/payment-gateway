import { CheckoutConfig } from '../application/config/checkout-config';
import { Customer } from '../domain/entities/customer';
import { Product } from '../domain/entities/product';
import { Transaction } from '../domain/entities/transaction';
import { CustomerRepositoryPort } from '../domain/ports/customer.repository.port';
import { DeliveryRepositoryPort } from '../domain/ports/delivery.repository.port';
import { PaymentGatewayPort } from '../domain/ports/payment-gateway.port';
import { ProductRepositoryPort } from '../domain/ports/product.repository.port';
import { SalesMetricsPort } from '../domain/ports/sales-metrics.port';
import { TransactionRepositoryPort } from '../domain/ports/transaction.repository.port';
import {
  TransactionalRepositories,
  UnitOfWorkPort,
} from '../domain/ports/unit-of-work.port';

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'product-1',
  name: 'Parlante',
  description: 'Parlante Bluetooth',
  priceInCents: 15_990_000,
  currency: 'COP',
  stock: 10,
  imageUrl: '/images/products/speaker.svg',
  ...overrides,
});

export const aCustomer = (overrides: Partial<Customer> = {}): Customer => ({
  id: 'customer-1',
  fullName: 'Ana Gomez',
  email: 'ana@example.com',
  phone: '+573001234567',
  ...overrides,
});

export const aTransaction = (
  overrides: Partial<Transaction> = {},
): Transaction => ({
  id: 'tx-1',
  reference: 'CHK-REF-1',
  productId: 'product-1',
  customerId: 'customer-1',
  quantity: 1,
  productAmountInCents: 15_990_000,
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_000_000,
  totalInCents: 17_290_000,
  currency: 'COP',
  status: 'PENDING',
  gatewayTransactionId: null,
  cardBrand: null,
  cardLastFour: null,
  shippingAddress: {
    addressLine: 'Calle 123 # 45-67',
    city: 'Bogota',
    region: 'Cundinamarca',
    country: 'CO',
    postalCode: '110111',
  },
  statusMessage: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  ...overrides,
});

export const checkoutConfig: CheckoutConfig = {
  fees: { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 },
  paymentPolling: { maxAttempts: 3, intervalMs: 0 },
};

export const mockProducts = (): jest.Mocked<ProductRepositoryPort> => ({
  findAll: jest.fn(),
  findById: jest.fn(),
  decrementStock: jest.fn(),
});

export const mockCustomers = (): jest.Mocked<CustomerRepositoryPort> => ({
  upsertByEmail: jest.fn(),
  findById: jest.fn(),
});

export const mockTransactions = (): jest.Mocked<TransactionRepositoryPort> => ({
  create: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
});

export const mockDeliveries = (): jest.Mocked<DeliveryRepositoryPort> => ({
  create: jest.fn(),
  findByTransactionId: jest.fn(),
});

export const mockGateway = (): jest.Mocked<PaymentGatewayPort> => ({
  tokenizeCard: jest.fn(),
  createPayment: jest.fn(),
  getPayment: jest.fn(),
});

export const mockSalesMetrics = (): jest.Mocked<SalesMetricsPort> => ({
  recordSettlement: jest.fn(),
});

/** Unidad de trabajo falsa que ejecuta el trabajo con los repositorios dados. */
export const fakeUnitOfWork = (
  repos: TransactionalRepositories,
): jest.Mocked<UnitOfWorkPort> => ({
  run: jest.fn((work) => work(repos)) as jest.Mocked<UnitOfWorkPort>['run'],
});
