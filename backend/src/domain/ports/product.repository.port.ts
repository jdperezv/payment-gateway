import { Product } from '../entities/product';
import { DomainError } from '../errors/domain-error';
import { Result } from '../shared/result';

export abstract class ProductRepositoryPort {
  abstract findAll(): Promise<Result<Product[], DomainError>>;

  abstract findById(id: string): Promise<Result<Product, DomainError>>;

  /**
   * Descuenta stock de forma atómica: solo tiene éxito si hay unidades suficientes
   * en el momento de la escritura (evita sobreventa con pagos concurrentes).
   */
  abstract decrementStock(
    id: string,
    quantity: number,
  ): Promise<Result<Product, DomainError>>;
}
