import { randomUUID } from 'node:crypto';
import { NewCustomer } from '../../domain/entities/customer';
import { ensureStockAvailable } from '../../domain/entities/product';
import {
  ShippingAddress,
  Transaction,
  calculatePricing,
} from '../../domain/entities/transaction';
import { DomainError, DomainErrors } from '../../domain/errors/domain-error';
import { CustomerRepositoryPort } from '../../domain/ports/customer.repository.port';
import { ProductRepositoryPort } from '../../domain/ports/product.repository.port';
import { TransactionRepositoryPort } from '../../domain/ports/transaction.repository.port';
import { AsyncResult, Result, err, ok } from '../../domain/shared/result';
import { CheckoutConfig } from '../config/checkout-config';

export const MAX_QUANTITY_PER_TRANSACTION = 5;

export interface CreateTransactionInput {
  readonly productId: string;
  readonly quantity: number;
  readonly customer: NewCustomer;
  readonly shippingAddress: ShippingAddress;
}

export const generateReference = (): string =>
  `CHK-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

const validateQuantity = (
  input: CreateTransactionInput,
): Result<CreateTransactionInput, DomainError> =>
  Number.isInteger(input.quantity) &&
  input.quantity >= 1 &&
  input.quantity <= MAX_QUANTITY_PER_TRANSACTION
    ? ok(input)
    : err(
        DomainErrors.invalidInput(
          `Quantity must be an integer between 1 and ${MAX_QUANTITY_PER_TRANSACTION}`,
        ),
      );

/**
 * Valida stock, registra al cliente y crea la transacción en estado PENDING.
 * Todavía no se cobra nada: eso ocurre en ProcessPaymentUseCase.
 */
export class CreateTransactionUseCase {
  constructor(
    private readonly products: ProductRepositoryPort,
    private readonly customers: CustomerRepositoryPort,
    private readonly transactions: TransactionRepositoryPort,
    private readonly config: CheckoutConfig,
    private readonly referenceGenerator: () => string = generateReference,
  ) {}

  execute(
    input: CreateTransactionInput,
  ): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(validateQuantity(input))
      .andThen(() => this.products.findById(input.productId))
      .andThen((product) => ensureStockAvailable(product, input.quantity))
      .andThen((product) =>
        AsyncResult.from(this.customers.upsertByEmail(input.customer))
          .map((customer) => ({ product, customer }))
          .toPromise(),
      )
      .andThen(({ product, customer }) =>
        this.transactions.create({
          reference: this.referenceGenerator(),
          productId: product.id,
          customerId: customer.id,
          quantity: input.quantity,
          ...calculatePricing({
            unitPriceInCents: product.priceInCents,
            quantity: input.quantity,
            fees: this.config.fees,
          }),
          currency: product.currency,
          status: 'PENDING',
          gatewayTransactionId: null,
          cardBrand: null,
          cardLastFour: null,
          shippingAddress: input.shippingAddress,
          statusMessage: null,
        }),
      )
      .toPromise();
  }
}
