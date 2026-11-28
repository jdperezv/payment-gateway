import { DataSource } from 'typeorm';
import {
  DomainError,
  DomainErrors,
} from '../../../../domain/errors/domain-error';
import {
  TransactionalRepositories,
  UnitOfWorkPort,
} from '../../../../domain/ports/unit-of-work.port';
import { Result, err } from '../../../../domain/shared/result';
import { TypeOrmDeliveryRepository } from './repositories/typeorm-delivery.repository';
import { TypeOrmProductRepository } from './repositories/typeorm-product.repository';
import { TypeOrmTransactionRepository } from './repositories/typeorm-transaction.repository';

/** Se lanza internamente para que TypeORM haga ROLLBACK cuando el trabajo devuelve Err. */
class RollbackSignal extends Error {
  constructor(readonly result: Result<never, DomainError>) {
    super('Unit of work rolled back');
  }
}

export class TypeOrmUnitOfWork extends UnitOfWorkPort {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  async run<T>(
    work: (repos: TransactionalRepositories) => Promise<Result<T, DomainError>>,
  ): Promise<Result<T, DomainError>> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const result = await work({
          products: new TypeOrmProductRepository(manager),
          transactions: new TypeOrmTransactionRepository(manager),
          deliveries: new TypeOrmDeliveryRepository(manager),
        });
        if (result.isErr()) {
          throw new RollbackSignal(err(result.error));
        }
        return result;
      });
    } catch (error) {
      if (error instanceof RollbackSignal) {
        return error.result;
      }
      return err(DomainErrors.persistence('Database transaction failed'));
    }
  }
}
