import { Delivery, NewDelivery } from '../entities/delivery';
import { DomainError } from '../errors/domain-error';
import { Result } from '../shared/result';

export abstract class DeliveryRepositoryPort {
  abstract create(
    delivery: NewDelivery,
  ): Promise<Result<Delivery, DomainError>>;

  abstract findByTransactionId(
    transactionId: string,
  ): Promise<Result<Delivery | null, DomainError>>;
}
