import { Product } from '../../domain/entities/product';
import { DomainError } from '../../domain/errors/domain-error';
import { ProductRepositoryPort } from '../../domain/ports/product.repository.port';
import { Result } from '../../domain/shared/result';

export class GetProductByIdUseCase {
  constructor(private readonly products: ProductRepositoryPort) {}

  execute(id: string): Promise<Result<Product, DomainError>> {
    return this.products.findById(id);
  }
}
