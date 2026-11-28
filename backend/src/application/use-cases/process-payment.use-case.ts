import { ensureStockAvailable } from '../../domain/entities/product';
import { Transaction, ensurePayable } from '../../domain/entities/transaction';
import { DomainError } from '../../domain/errors/domain-error';
import { CustomerRepositoryPort } from '../../domain/ports/customer.repository.port';
import {
  CardData,
  CardToken,
  GatewayPayment,
  PaymentGatewayPort,
} from '../../domain/ports/payment-gateway.port';
import { ProductRepositoryPort } from '../../domain/ports/product.repository.port';
import { TransactionRepositoryPort } from '../../domain/ports/transaction.repository.port';
import { AsyncResult, Result, err } from '../../domain/shared/result';
import { CheckoutConfig } from '../config/checkout-config';
import { TransactionSettlementService } from '../services/transaction-settlement.service';

export interface ProcessPaymentInput {
  readonly transactionId: string;
  readonly card: CardData;
  readonly installments: number;
}

export type Sleep = (ms: number) => Promise<void>;

const defaultSleep: Sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

interface PaymentContext {
  readonly transaction: Transaction;
  readonly cardToken: CardToken;
}

/**
 * Cobra una transacción PENDING:
 * valida estado y stock → tokeniza la tarjeta → crea el pago en la pasarela →
 * espera el resultado → liquida (aprueba + stock + entrega, o rechaza).
 */
export class ProcessPaymentUseCase {
  constructor(
    private readonly transactions: TransactionRepositoryPort,
    private readonly products: ProductRepositoryPort,
    private readonly customers: CustomerRepositoryPort,
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly settlement: TransactionSettlementService,
    private readonly config: CheckoutConfig,
    private readonly sleep: Sleep = defaultSleep,
  ) {}

  execute(
    input: ProcessPaymentInput,
  ): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(this.transactions.findById(input.transactionId))
      .andThen(ensurePayable)
      .tap((transaction) =>
        AsyncResult.from(this.products.findById(transaction.productId))
          .andThen((product) =>
            ensureStockAvailable(product, transaction.quantity),
          )
          .toPromise(),
      )
      .andThen((transaction) =>
        AsyncResult.from(this.paymentGateway.tokenizeCard(input.card))
          .map((cardToken): PaymentContext => ({ transaction, cardToken }))
          .toPromise(),
      )
      .andThen((context) => this.submitPayment(context, input.installments))
      .toPromise();
  }

  private submitPayment(
    { transaction, cardToken }: PaymentContext,
    installments: number,
  ): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(this.customers.findById(transaction.customerId))
      .andThen((customer) =>
        AsyncResult.from(
          this.paymentGateway.createPayment({
            reference: transaction.reference,
            amountInCents: transaction.totalInCents,
            currency: transaction.currency,
            customerEmail: customer.email,
            cardToken: cardToken.token,
            installments,
          }),
        )
          .orElse((error) => this.markAsFailed(transaction, error))
          .toPromise(),
      )
      .andThen((payment) =>
        AsyncResult.from(
          this.transactions.update(transaction.id, {
            gatewayTransactionId: payment.id,
            cardBrand: cardToken.brand,
            cardLastFour: cardToken.lastFour,
          }),
        )
          .andThen(async (pending) =>
            this.settlement.settle(
              pending,
              await this.waitForFinalStatus(payment),
            ),
          )
          .toPromise(),
      )
      .toPromise();
  }

  /** Si la pasarela no pudo crear el pago, la transacción queda en ERROR y se propaga el error. */
  private async markAsFailed(
    transaction: Transaction,
    error: DomainError,
  ): Promise<Result<GatewayPayment, DomainError>> {
    const updated = await this.transactions.update(transaction.id, {
      status: 'ERROR',
      statusMessage: error.message,
    });
    return updated.andThen(() => err<DomainError, GatewayPayment>(error));
  }

  /**
   * La pasarela responde PENDING al crear el pago y lo resuelve unos segundos después.
   * Se consulta hasta `maxAttempts` veces; si sigue PENDING se devuelve tal cual
   * y GET /transactions/:id lo sincronizará más tarde.
   */
  private async waitForFinalStatus(
    payment: GatewayPayment,
  ): Promise<GatewayPayment> {
    const { maxAttempts, intervalMs } = this.config.paymentPolling;
    let current = payment;
    for (
      let attempt = 0;
      attempt < maxAttempts && current.status === 'PENDING';
      attempt++
    ) {
      await this.sleep(intervalMs);
      const result = await this.paymentGateway.getPayment(current.id);
      if (result.isErr()) {
        return current;
      }
      current = result.value;
    }
    return current;
  }
}
