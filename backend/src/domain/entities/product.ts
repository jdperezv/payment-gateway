import { DomainError, DomainErrors } from '../errors/domain-error';
import { Result, err, ok } from '../shared/result';

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly priceInCents: number;
  readonly currency: string;
  readonly stock: number;
  readonly imageUrl: string | null;
}

export const ensureStockAvailable = (
  product: Product,
  quantity: number,
): Result<Product, DomainError> =>
  product.stock >= quantity
    ? ok(product)
    : err(DomainErrors.insufficientStock(product.stock, quantity));
