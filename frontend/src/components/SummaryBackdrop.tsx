import { stepChanged, submitPayment } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import {
  selectHasCardSecrets,
  selectOrderSummary,
  selectSelectedProduct,
} from '../store/selectors';
import { formatMoney } from '../utils/money';
import { CardBrandLogo } from './CardBrandLogo';
import { Spinner } from './Spinner';

/**
 * Paso 3: resumen en un componente Backdrop (Material Design).
 * La capa trasera muestra el contexto (producto); la capa frontal sube con el detalle del pago.
 */
export function SummaryBackdrop() {
  const dispatch = useAppDispatch();
  const checkout = useAppSelector((state) => state.checkout);
  const product = useAppSelector(selectSelectedProduct);
  const summary = useAppSelector(selectOrderSummary);
  const hasCardSecrets = useAppSelector(selectHasCardSecrets);
  const processing = checkout.paymentStatus === 'processing';
  const currency = product?.currency ?? 'COP';

  return (
    <div className="backdrop" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <div className="backdrop__back">
        <div className="backdrop__back-content">
          <button
            type="button"
            className="backdrop__back-button"
            onClick={() => dispatch(stepChanged(2))}
            disabled={processing}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            Editar datos
          </button>
          {product && (
            <div className="backdrop__product">
              {product.imageUrl && (
                <img src={product.imageUrl} alt="" width={72} height={54} decoding="async" />
              )}
              <div>
                <p className="backdrop__product-name">{product.name}</p>
                <p className="backdrop__product-meta">
                  {checkout.quantity} × {formatMoney(product.priceInCents, currency)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <section className="backdrop__front">
        <span className="backdrop__handle" aria-hidden="true" />
        <h2 id="summary-title">Resumen del pago</h2>

        {!summary ? (
          <div className="page-state">
            <Spinner label="Calculando total" />
          </div>
        ) : (
          <dl className="summary">
            <div className="summary__row">
              <dt>Producto</dt>
              <dd>{formatMoney(summary.productAmountInCents, currency)}</dd>
            </div>
            <div className="summary__row">
              <dt>Base fee</dt>
              <dd>{formatMoney(summary.baseFeeInCents, currency)}</dd>
            </div>
            <div className="summary__row">
              <dt>Delivery fee</dt>
              <dd>{formatMoney(summary.deliveryFeeInCents, currency)}</dd>
            </div>
            <div className="summary__row summary__row--total">
              <dt>Total</dt>
              <dd data-testid="summary-total">{formatMoney(summary.totalInCents, currency)}</dd>
            </div>
          </dl>
        )}

        <div className="summary__details">
          {checkout.card && (
            <p className="summary__detail">
              <CardBrandLogo brand={checkout.card.brand} className="summary__brand" />
              <span>
                •••• {checkout.card.lastFour} · {checkout.installments}{' '}
                {checkout.installments === 1 ? 'cuota' : 'cuotas'}
              </span>
            </p>
          )}
          {checkout.shippingAddress && (
            <p className="summary__detail summary__detail--muted">
              Envío a {checkout.shippingAddress.addressLine}, {checkout.shippingAddress.city}
            </p>
          )}
        </div>

        {checkout.error && (
          <p className="alert alert--error" role="alert">
            {checkout.error}
          </p>
        )}

        {hasCardSecrets ? (
          <button
            type="button"
            className="button button--primary button--block button--large"
            onClick={() => void dispatch(submitPayment())}
            disabled={processing || !summary}
          >
            {processing ? (
              <>
                <Spinner label="Procesando pago" /> Procesando pago…
              </>
            ) : (
              `Pagar ${summary ? formatMoney(summary.totalInCents, currency) : ''}`
            )}
          </button>
        ) : (
          <div className="alert alert--info">
            <p>Por seguridad no guardamos los datos de tu tarjeta al recargar la página.</p>
            <button
              type="button"
              className="button button--secondary button--block"
              onClick={() => dispatch(stepChanged(2))}
            >
              Ingresar tarjeta de nuevo
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
