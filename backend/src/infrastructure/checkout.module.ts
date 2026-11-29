import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { CheckoutConfig } from '../application/config/checkout-config';
import { TransactionSettlementService } from '../application/services/transaction-settlement.service';
import { CreateTransactionUseCase } from '../application/use-cases/create-transaction.use-case';
import { GetCheckoutFeesUseCase } from '../application/use-cases/get-checkout-fees.use-case';
import { GetProductByIdUseCase } from '../application/use-cases/get-product-by-id.use-case';
import { GetProductsUseCase } from '../application/use-cases/get-products.use-case';
import { GetTransactionUseCase } from '../application/use-cases/get-transaction.use-case';
import { ProcessPaymentUseCase } from '../application/use-cases/process-payment.use-case';
import { CustomerRepositoryPort } from '../domain/ports/customer.repository.port';
import { DeliveryRepositoryPort } from '../domain/ports/delivery.repository.port';
import { SalesMetricsPort } from '../domain/ports/sales-metrics.port';
import { CloudWatchEmfSalesMetricsAdapter } from './adapters/outbound/metrics/cloudwatch-emf-sales-metrics.adapter';
import { PaymentGatewayPort } from '../domain/ports/payment-gateway.port';
import { ProductRepositoryPort } from '../domain/ports/product.repository.port';
import { TransactionRepositoryPort } from '../domain/ports/transaction.repository.port';
import { UnitOfWorkPort } from '../domain/ports/unit-of-work.port';
import { CheckoutController } from './adapters/inbound/http/controllers/checkout.controller';
import { HealthController } from './adapters/inbound/http/controllers/health.controller';
import { ProductsController } from './adapters/inbound/http/controllers/products.controller';
import { TransactionsController } from './adapters/inbound/http/controllers/transactions.controller';
import { SandboxPaymentGatewayAdapter } from './adapters/outbound/payment/sandbox-payment-gateway.adapter';
import { TypeOrmCustomerRepository } from './adapters/outbound/persistence/repositories/typeorm-customer.repository';
import { TypeOrmDeliveryRepository } from './adapters/outbound/persistence/repositories/typeorm-delivery.repository';
import { TypeOrmProductRepository } from './adapters/outbound/persistence/repositories/typeorm-product.repository';
import { TypeOrmTransactionRepository } from './adapters/outbound/persistence/repositories/typeorm-transaction.repository';
import { TypeOrmUnitOfWork } from './adapters/outbound/persistence/typeorm-unit-of-work';
import { EnvironmentVariables } from './config/environment';

type Env = ConfigService<EnvironmentVariables, true>;

/**
 * Composition root: aquí (y solo aquí) se conectan los puertos del dominio
 * con sus adaptadores concretos. El dominio y la aplicación no conocen NestJS.
 */
@Module({
  controllers: [
    ProductsController,
    TransactionsController,
    CheckoutController,
    HealthController,
  ],
  providers: [
    {
      provide: GetCheckoutFeesUseCase,
      inject: [CheckoutConfig],
      useFactory: (config: CheckoutConfig) =>
        new GetCheckoutFeesUseCase(config),
    },
    // ---- Adaptadores de salida ----
    {
      provide: ProductRepositoryPort,
      inject: [DataSource],
      useFactory: (ds: DataSource) => new TypeOrmProductRepository(ds.manager),
    },
    {
      provide: CustomerRepositoryPort,
      inject: [DataSource],
      useFactory: (ds: DataSource) => new TypeOrmCustomerRepository(ds.manager),
    },
    {
      provide: TransactionRepositoryPort,
      inject: [DataSource],
      useFactory: (ds: DataSource) =>
        new TypeOrmTransactionRepository(ds.manager),
    },
    {
      provide: DeliveryRepositoryPort,
      inject: [DataSource],
      useFactory: (ds: DataSource) => new TypeOrmDeliveryRepository(ds.manager),
    },
    {
      provide: UnitOfWorkPort,
      inject: [DataSource],
      useFactory: (ds: DataSource) => new TypeOrmUnitOfWork(ds),
    },
    {
      provide: SalesMetricsPort,
      useFactory: () => new CloudWatchEmfSalesMetricsAdapter(),
    },
    {
      provide: PaymentGatewayPort,
      inject: [ConfigService],
      useFactory: (env: Env) =>
        new SandboxPaymentGatewayAdapter({
          baseUrl: env.get('PAYMENT_GATEWAY_URL', { infer: true }),
          publicKey: env.get('PAYMENT_GATEWAY_PUBLIC_KEY', { infer: true }),
          privateKey: env.get('PAYMENT_GATEWAY_PRIVATE_KEY', { infer: true }),
          integritySecret: env.get('PAYMENT_GATEWAY_INTEGRITY_SECRET', {
            infer: true,
          }),
          timeoutMs: env.get('PAYMENT_GATEWAY_TIMEOUT_MS', { infer: true }),
        }),
    },
    {
      provide: CheckoutConfig,
      inject: [ConfigService],
      useFactory: (env: Env): CheckoutConfig => ({
        fees: {
          baseFeeInCents: env.get('BASE_FEE_IN_CENTS', { infer: true }),
          deliveryFeeInCents: env.get('DELIVERY_FEE_IN_CENTS', { infer: true }),
        },
        paymentPolling: {
          maxAttempts: env.get('PAYMENT_POLL_ATTEMPTS', { infer: true }),
          intervalMs: env.get('PAYMENT_POLL_INTERVAL_MS', { infer: true }),
        },
      }),
    },

    // ---- Aplicación ----
    {
      provide: TransactionSettlementService,
      inject: [
        TransactionRepositoryPort,
        PaymentGatewayPort,
        UnitOfWorkPort,
        ProductRepositoryPort,
        SalesMetricsPort,
      ],
      useFactory: (
        transactions: TransactionRepositoryPort,
        gateway: PaymentGatewayPort,
        uow: UnitOfWorkPort,
        products: ProductRepositoryPort,
        salesMetrics: SalesMetricsPort,
      ) =>
        new TransactionSettlementService(
          transactions,
          gateway,
          uow,
          products,
          salesMetrics,
        ),
    },
    {
      provide: GetProductsUseCase,
      inject: [ProductRepositoryPort],
      useFactory: (products: ProductRepositoryPort) =>
        new GetProductsUseCase(products),
    },
    {
      provide: GetProductByIdUseCase,
      inject: [ProductRepositoryPort],
      useFactory: (products: ProductRepositoryPort) =>
        new GetProductByIdUseCase(products),
    },
    {
      provide: CreateTransactionUseCase,
      inject: [
        ProductRepositoryPort,
        CustomerRepositoryPort,
        TransactionRepositoryPort,
        CheckoutConfig,
      ],
      useFactory: (
        products: ProductRepositoryPort,
        customers: CustomerRepositoryPort,
        transactions: TransactionRepositoryPort,
        config: CheckoutConfig,
      ) =>
        new CreateTransactionUseCase(products, customers, transactions, config),
    },
    {
      provide: ProcessPaymentUseCase,
      inject: [
        TransactionRepositoryPort,
        ProductRepositoryPort,
        CustomerRepositoryPort,
        PaymentGatewayPort,
        TransactionSettlementService,
        CheckoutConfig,
      ],
      useFactory: (
        transactions: TransactionRepositoryPort,
        products: ProductRepositoryPort,
        customers: CustomerRepositoryPort,
        gateway: PaymentGatewayPort,
        settlement: TransactionSettlementService,
        config: CheckoutConfig,
      ) =>
        new ProcessPaymentUseCase(
          transactions,
          products,
          customers,
          gateway,
          settlement,
          config,
        ),
    },
    {
      provide: GetTransactionUseCase,
      inject: [TransactionRepositoryPort, TransactionSettlementService],
      useFactory: (
        transactions: TransactionRepositoryPort,
        settlement: TransactionSettlementService,
      ) => new GetTransactionUseCase(transactions, settlement),
    },
  ],
})
export class CheckoutModule {}
