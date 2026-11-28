import { Customer, NewCustomer } from '../entities/customer';
import { DomainError } from '../errors/domain-error';
import { Result } from '../shared/result';

export abstract class CustomerRepositoryPort {
  /** Crea el cliente o actualiza sus datos si el correo ya existe. */
  abstract upsertByEmail(
    customer: NewCustomer,
  ): Promise<Result<Customer, DomainError>>;

  abstract findById(id: string): Promise<Result<Customer, DomainError>>;
}
