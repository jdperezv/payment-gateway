import { EntityManager } from 'typeorm';
import {
  NewTransaction,
  Transaction,
} from '../../../../../domain/entities/transaction';
import {
  DomainError,
  DomainErrors,
} from '../../../../../domain/errors/domain-error';
import {
  TransactionChanges,
  TransactionRepositoryPort,
} from '../../../../../domain/ports/transaction.repository.port';
import { AsyncResult, Result } from '../../../../../domain/shared/result';
import { TransactionOrmEntity } from '../entities/transaction.orm-entity';
import { toTransaction } from '../mappers';
import { attempt, attemptFound } from '../persistence-utils';

export class TypeOrmTransactionRepository extends TransactionRepositoryPort {
  constructor(private readonly manager: EntityManager) {
    super();
  }

  private get repository() {
    return this.manager.getRepository(TransactionOrmEntity);
  }

  create(
    transaction: NewTransaction,
  ): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(
      attempt(() => this.repository.save(this.repository.create(transaction))),
    )
      .andThen((saved) => this.findById(saved.id))
      .toPromise();
  }

  findById(id: string): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(
      attemptFound(
        () => this.repository.findOneBy({ id }),
        () => DomainErrors.transactionNotFound(id),
      ),
    )
      .map(toTransaction)
      .toPromise();
  }

  update(
    id: string,
    changes: TransactionChanges,
  ): Promise<Result<Transaction, DomainError>> {
    return AsyncResult.from(attempt(() => this.repository.update(id, changes)))
      .andThen(() => this.findById(id))
      .toPromise();
  }
}
