import { DomainError } from '../errors/domain-error';
import { Result } from '../shared/result';
import { DeliveryRepositoryPort } from './delivery.repository.port';
import { ProductRepositoryPort } from './product.repository.port';
import { TransactionRepositoryPort } from './transaction.repository.port';

export interface TransactionalRepositories {
  readonly products: ProductRepositoryPort;
  readonly transactions: TransactionRepositoryPort;
  readonly deliveries: DeliveryRepositoryPort;
}

/**
 * Ejecuta varias operaciones de persistencia como una sola unidad atómica.
 * Si el trabajo devuelve `Err`, todos los cambios se revierten.
 */
export abstract class UnitOfWorkPort {
  abstract run<T>(
    work: (repos: TransactionalRepositories) => Promise<Result<T, DomainError>>,
  ): Promise<Result<T, DomainError>>;
}
