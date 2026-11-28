import { useState } from 'react';
import type { Product } from '../types';
import { formatMoney } from '../utils/money';

export const MAX_QUANTITY = 5;

interface ProductCardProps {
  product: Product;
  priority?: boolean;
  onPay: (productId: string, quantity: number) => void;
}

export function ProductCard({ product, priority = false, onPay }: ProductCardProps) {
  const [quantity, setQuantity] = useState(1);
  const maxQuantity = Math.min(MAX_QUANTITY, product.stock);
  const outOfStock = product.stock === 0;
  const lowStock = !outOfStock && product.stock <= 5;
  const safeQuantity = Math.min(quantity, Math.max(maxQuantity, 1));

  return (
    <article className="product-card" aria-labelledby={`product-${product.id}`}>
      <div className="product-card__media">
        {product.imageUrl && (
          <img
            src={product.imageUrl}
            alt={product.name}
            width={480}
            height={360}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
          />
        )}
        <span
          className={`badge ${outOfStock ? 'badge--danger' : lowStock ? 'badge--warning' : 'badge--ok'}`}
        >
          {outOfStock
            ? 'Agotado'
            : `${product.stock} ${product.stock === 1 ? 'unidad disponible' : 'unidades disponibles'}`}
        </span>
      </div>

      <div className="product-card__body">
        <h2 className="product-card__title" id={`product-${product.id}`}>
          {product.name}
        </h2>
        <p className="product-card__description">{product.description}</p>

        <div className="product-card__footer">
          <p className="product-card__price">
            {formatMoney(product.priceInCents, product.currency)}
          </p>

          {!outOfStock && (
            <div className="stepper" role="group" aria-label={`Cantidad de ${product.name}`}>
              <button
                type="button"
                className="stepper__button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={safeQuantity <= 1}
                aria-label="Disminuir cantidad"
              >
                −
              </button>
              <output className="stepper__value" aria-live="polite">
                {safeQuantity}
              </output>
              <button
                type="button"
                className="stepper__button"
                onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                disabled={safeQuantity >= maxQuantity}
                aria-label="Aumentar cantidad"
              >
                +
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="button button--primary button--block"
          disabled={outOfStock}
          onClick={() => onPay(product.id, safeQuantity)}
        >
          <svg className="button__icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M2.5 9.5h19" stroke="currentColor" strokeWidth="1.8" />
            <path d="M6 15h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Pay with credit card
        </button>
      </div>
    </article>
  );
}
