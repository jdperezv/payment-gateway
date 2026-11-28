import { EntityManager } from 'typeorm';
import { Product } from '../../../../../domain/entities/product';
import {
  DomainError,
  DomainErrors,
} from '../../../../../domain/errors/domain-error';
import { ProductRepositoryPort } from '../../../../../domain/ports/product.repository.port';
import { AsyncResult, Result, err } from '../../../../../domain/shared/result';
import { ProductOrmEntity } from '../entities/product.orm-entity';
import { toProduct } from '../mappers';
import { attempt, attemptFound } from '../persistence-utils';

export class TypeOrmProductRepository extends ProductRepositoryPort {
  constructor(private readonly manager: EntityManager) {
    super();
  }

  private get repository() {
    return this.manager.getRepository(ProductOrmEntity);
  }

  findAll(): Promise<Result<Product[], DomainError>> {
    return AsyncResult.from(
      attempt(() => this.repository.find({ order: { name: 'ASC' } })),
    )
      .map((rows) => rows.map(toProduct))
      .toPromise();
  }

  findById(id: string): Promise<Result<Product, DomainError>> {
    return AsyncResult.from(
      attemptFound(
        () => this.repository.findOneBy({ id }),
        () => DomainErrors.productNotFound(id),
      ),
    )
      .map(toProduct)
      .toPromise();
  }

  decrementStock(
    id: string,
    quantity: number,
  ): Promise<Result<Product, DomainError>> {
    return AsyncResult.from(
      attempt(() =>
        this.repository
          .createQueryBuilder()
          .update(ProductOrmEntity)
          .set({ stock: () => 'stock - :quantity' })
          .where('id = :id AND stock >= :quantity', { id, quantity })
          .execute(),
      ),
    )
      .andThen(async (update) => {
        const current = await this.findById(id);
        if (update.affected) {
          return current;
        }
        // Nada se actualizó: o no existe el producto, o no hay unidades suficientes.
        return current.andThen((product) =>
          err<DomainError, Product>(
            DomainErrors.insufficientStock(product.stock, quantity),
          ),
        );
      })
      .toPromise();
  }
}
