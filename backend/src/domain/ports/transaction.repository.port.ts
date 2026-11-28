import { NewTransaction, Transaction } from '../entities/transaction';
import { DomainError } from '../errors/domain-error';
import { Result } from '../shared/result';

export type TransactionChanges = Partial<
  Pick<
    Transaction,
    | 'status'
    | 'gatewayTransactionId'
    | 'cardBrand'
    | 'cardLastFour'
    | 'statusMessage'
  >
>;

export abstract class TransactionRepositoryPort {
  abstract create(
    transaction: NewTransaction,
  ): Promise<Result<Transaction, DomainError>>;

  abstract findById(id: string): Promise<Result<Transaction, DomainError>>;

  abstract update(
    id: string,
    changes: TransactionChanges,
  ): Promise<Result<Transaction, DomainError>>;
}
