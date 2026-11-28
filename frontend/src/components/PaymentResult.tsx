import { useEffect, useRef } from 'react';
import { checkoutReset, pollTransaction } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { fetchProducts } from '../store/productsSlice';
import type { TransactionStatus } from '../types';
import { formatMoney } from '../utils/money';
import { Spinner } from './Spinner';

const COPY: Record<TransactionStatus, { title: string; message: string; tone: string }> = {
  APPROVED: {
    title: '¡Pago aprobado!',
    message: 'Tu pedido está confirmado y ya asignamos la entrega.',
    tone: 'success',
  },
  DECLINED: {
    title: 'Pago rechazado',
    message: 'Tu banco rechazó el pago. No se realizó ningún cobro.',
    tone: 'error',
  },
  VOIDED: {
    title: 'Pago anulado',
    message: 'El pago fue anulado. No se realizó ningún cobro.',
    tone: 'error',
  },
  ERROR: {
    title: 'No pudimos procesar el pago',
    message: 'Ocurrió un problema con el procesador de pagos.',
    tone: 'error',
  },
  PENDING: {
    title: 'Pago en verificación',
    message: 'Estamos esperando la confirmación del pago.',
    tone: 'pending',
  },
};

/** Paso 4: estado final de la transacción. El botón lleva al paso 5 (volver al producto). */
export function PaymentResult() {
  const dispatch = useAppDispatch();
  const { transaction, paymentStatus, error } = useAppSelector((state) => state.checkout);
  const pollStarted = useRef(false);

  useEffect(() => {
    if (paymentStatus === 'polling' && !pollStarted.current) {
      pollStarted.current = true;
      void dispatch(pollTransaction());
    }
  }, [dispatch, paymentStatus]);

  const backToStore = () => {
    dispatch(checkoutReset());
    void dispatch(fetchProducts());
  };

  if (paymentStatus === 'polling' || !transaction) {
    return (
      <section className="result result--pending" aria-live="polite">
        <Spinner label="Verificando pago" />
        <h2>Confirmando tu pago…</h2>
        <p>Esto puede tardar unos segundos. No cierres esta página.</p>
      </section>
    );
  }

  const copy = COPY[transaction.status];

  return (
    <section className={`result result--${copy.tone}`} aria-live="polite">
      <div className="result__icon" aria-hidden="true">
        {copy.tone === 'success' ? (
          <svg viewBox="0 0 24 24">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : copy.tone === 'error' ? (
          <svg viewBox="0 0 24 24">
            <path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24">
            <path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        )}
      </div>

      <h2>{copy.title}</h2>
      <p>{error ?? copy.message}</p>

      <dl className="result__details">
        <div>
          <dt>Referencia</dt>
          <dd data-testid="transaction-reference">{transaction.reference}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{formatMoney(transaction.totalInCents, transaction.currency)}</dd>
        </div>
        {transaction.cardLastFour && (
          <div>
            <dt>Tarjeta</dt>
            <dd>
              {transaction.cardBrand} •••• {transaction.cardLastFour}
            </dd>
          </div>
        )}
        {transaction.status === 'APPROVED' && (
          <div>
            <dt>Entrega</dt>
            <dd>
              {transaction.shippingAddress.addressLine}, {transaction.shippingAddress.city}
            </dd>
          </div>
        )}
      </dl>

      <button type="button" className="button button--primary button--block" onClick={backToStore}>
        Volver a la tienda
      </button>
    </section>
  );
}
