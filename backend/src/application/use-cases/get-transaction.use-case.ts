import { Transaction } from '../../domain/entities/transaction';
import { DomainError } from '../../domain/errors/domain-error';
import { TransactionRepositoryPort } from '../../domain/ports/transaction.repository.port';
import { AsyncResult, Result } from '../../domain/shared/result';
import { TransactionSettlementService } from '../services/transaction-settlement.service';

/**
 * Devuelve la transacción. Si quedó PENDING en la pasarela, primero sincroniza
 * su estado: así el frontend puede consultar hasta obtener el resultado final.
 */
export class GetTransactionUseCase {
  constructor(
    private readonly transactions: TransactionRepositoryPort,
    private readonly settlement: TransactionSettlementService,
  ) {}

  execute(id: string): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(this.transactions.findById(id))
      .andThen((transaction) => this.settlement.syncWithGateway(transaction))
      .toPromise();
  }
}
