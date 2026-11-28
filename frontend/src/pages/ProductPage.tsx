import { ProductCard } from '../components/ProductCard';
import { Spinner } from '../components/Spinner';
import { productSelected } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { fetchProducts } from '../store/productsSlice';

export function ProductPage() {
  const dispatch = useAppDispatch();
  const { items, status, error } = useAppSelector((state) => state.products);

  if (status === 'loading' && items.length === 0) {
    return (
      <div className="page-state">
        <Spinner label="Cargando productos" />
        <p>Cargando productos…</p>
      </div>
    );
  }

  if (status === 'failed' && items.length === 0) {
    return (
      <div className="page-state" role="alert">
        <p>{error}</p>
        <button
          type="button"
          className="button button--secondary"
          onClick={() => void dispatch(fetchProducts())}
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <section aria-labelledby="catalog-title">
      <div className="catalog__intro">
        <h1 id="catalog-title">Tecnología para tu día a día</h1>
        <p>Envío a toda Colombia. Paga seguro con tarjeta de crédito.</p>
      </div>
      <div className="catalog">
        {items.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            priority={index < 2}
            onPay={(productId, quantity) =>
              dispatch(productSelected({ productId, quantity }))
            }
          />
        ))}
      </div>
    </section>
  );
}
