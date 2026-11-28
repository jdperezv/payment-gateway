import { EntityManager } from 'typeorm';
import { Customer, NewCustomer } from '../../../../../domain/entities/customer';
import {
  DomainError,
  DomainErrors,
} from '../../../../../domain/errors/domain-error';
import { CustomerRepositoryPort } from '../../../../../domain/ports/customer.repository.port';
import { AsyncResult, Result } from '../../../../../domain/shared/result';
import { CustomerOrmEntity } from '../entities/customer.orm-entity';
import { toCustomer } from '../mappers';
import { attempt, attemptFound } from '../persistence-utils';

export class TypeOrmCustomerRepository extends CustomerRepositoryPort {
  constructor(private readonly manager: EntityManager) {
    super();
  }

  private get repository() {
    return this.manager.getRepository(CustomerOrmEntity);
  }

  upsertByEmail(customer: NewCustomer): Promise<Result<Customer, DomainError>> {
    const email = customer.email.trim().toLowerCase();
    return AsyncResult.from(
      attempt(() => this.repository.upsert({ ...customer, email }, ['email'])),
    )
      .andThen(() =>
        attemptFound(
          () => this.repository.findOneBy({ email }),
          () => DomainErrors.persistence('Customer could not be saved'),
        ),
      )
      .map(toCustomer)
      .toPromise();
  }

  findById(id: string): Promise<Result<Customer, DomainError>> {
    return AsyncResult.from(
      attemptFound(
        () => this.repository.findOneBy({ id }),
        () => DomainErrors.persistence(`Customer ${id} was not found`),
      ),
    )
      .map(toCustomer)
      .toPromise();
  }
}
