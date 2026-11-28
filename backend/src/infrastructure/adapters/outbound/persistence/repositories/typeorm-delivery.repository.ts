import { EntityManager } from 'typeorm';
import { Delivery, NewDelivery } from '../../../../../domain/entities/delivery';
import { DomainError } from '../../../../../domain/errors/domain-error';
import { DeliveryRepositoryPort } from '../../../../../domain/ports/delivery.repository.port';
import { AsyncResult, Result } from '../../../../../domain/shared/result';
import { DeliveryOrmEntity } from '../entities/delivery.orm-entity';
import { toDelivery } from '../mappers';
import { attempt } from '../persistence-utils';

export class TypeOrmDeliveryRepository extends DeliveryRepositoryPort {
  constructor(private readonly manager: EntityManager) {
    super();
  }

  private get repository() {
    return this.manager.getRepository(DeliveryOrmEntity);
  }

  create(delivery: NewDelivery): Promise<Result<Delivery, DomainError>> {
    return AsyncResult.from(
      attempt(() => this.repository.save(this.repository.create(delivery))),
    )
      .map(toDelivery)
      .toPromise();
  }

  findByTransactionId(
    transactionId: string,
  ): Promise<Result<Delivery | null, DomainError>> {
    return AsyncResult.from(
      attempt(() => this.repository.findOneBy({ transactionId })),
    )
      .map((row) => (row ? toDelivery(row) : null))
      .toPromise();
  }
}
