import { deliveryFromTransaction } from '../../domain/entities/delivery';
import { Transaction } from '../../domain/entities/transaction';
import { DomainError } from '../../domain/errors/domain-error';
import {
  GatewayPayment,
  PaymentGatewayPort,
} from '../../domain/ports/payment-gateway.port';
import { TransactionRepositoryPort } from '../../domain/ports/transaction.repository.port';
import { UnitOfWorkPort } from '../../domain/ports/unit-of-work.port';
import { AsyncResult, Result, err, ok } from '../../domain/shared/result';

export const STOCK_EXHAUSTED_AFTER_APPROVAL_MESSAGE =
  'Payment approved but stock ran out before settlement; a refund is required';

/**
 * Aplica el resultado de la pasarela sobre la transacción local:
 * - APPROVED: descuenta stock, aprueba la transacción y asigna la entrega (atómico).
 * - DECLINED / VOIDED / ERROR: solo actualiza el estado.
 * - PENDING: no cambia nada; se volverá a sincronizar después.
 */
export class TransactionSettlementService {
  constructor(
    private readonly transactions: TransactionRepositoryPort,
    private readonly paymentGateway: PaymentGatewayPort,
    private readonly unitOfWork: UnitOfWorkPort,
  ) {}

  settle(
    transaction: Transaction,
    payment: GatewayPayment,
  ): Promise<Result<Transaction, DomainError>> {
    switch (payment.status) {
      case 'PENDING':
        return Promise.resolve(ok(transaction));
      case 'APPROVED':
        return this.settleApproved(transaction, payment);
      default:
        return this.transactions.update(transaction.id, {
          status: payment.status,
          statusMessage: payment.statusMessage,
        });
    }
  }

  /**
   * Si la transacción sigue PENDING pero ya fue enviada a la pasarela,
   * consulta su estado actual. Un fallo de la pasarela no rompe la lectura:
   * se devuelve la transacción tal como está.
   */
  syncWithGateway(
    transaction: Transaction,
  ): Promise<Result<Transaction, DomainError>> {
    const { status, gatewayTransactionId } = transaction;
    if (status !== 'PENDING' || !gatewayTransactionId) {
      return Promise.resolve(ok(transaction));
    }
    return AsyncResult.from(
      this.paymentGateway.getPayment(gatewayTransactionId),
    )
      .andThen((payment) => this.settle(transaction, payment))
      .orElse((error) =>
        error.code === 'PAYMENT_GATEWAY_ERROR'
          ? ok<Transaction, DomainError>(transaction)
          : err<DomainError, Transaction>(error),
      )
      .toPromise();
  }

  private settleApproved(
    transaction: Transaction,
    payment: GatewayPayment,
  ): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(
      this.unitOfWork.run((repos) =>
        AsyncResult.from(
          repos.products.decrementStock(
            transaction.productId,
            transaction.quantity,
          ),
        )
          .andThen(() =>
            repos.transactions.update(transaction.id, {
              status: 'APPROVED',
              statusMessage: payment.statusMessage,
            }),
          )
          .tap((approved) =>
            repos.deliveries.create(deliveryFromTransaction(approved)),
          )
          .toPromise(),
      ),
    )
      .orElse((error) =>
        error.code === 'INSUFFICIENT_STOCK'
          ? this.transactions.update(transaction.id, {
              status: 'ERROR',
              statusMessage: STOCK_EXHAUSTED_AFTER_APPROVAL_MESSAGE,
            })
          : err<DomainError, Transaction>(error),
      )
      .toPromise();
  }
}
