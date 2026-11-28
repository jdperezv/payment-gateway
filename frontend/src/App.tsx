import { useEffect } from 'react';
import { CheckoutModal } from './components/CheckoutModal';
import { PaymentResult } from './components/PaymentResult';
import { StepIndicator } from './components/StepIndicator';
import { SummaryBackdrop } from './components/SummaryBackdrop';
import { ProductPage } from './pages/ProductPage';
import { useAppDispatch, useAppSelector } from './store';
import { fetchFees } from './store/checkoutSlice';
import { fetchProducts } from './store/productsSlice';

export default function App() {
  const dispatch = useAppDispatch();
  const step = useAppSelector((state) => state.checkout.step);
  const productsLoaded = useAppSelector((state) => state.products.status === 'succeeded');

  useEffect(() => {
    void dispatch(fetchProducts());
    void dispatch(fetchFees());
  }, [dispatch]);

  // Evita que la página de fondo haga scroll mientras hay un modal o backdrop abierto.
  useEffect(() => {
    document.body.classList.toggle('no-scroll', step === 2 || step === 3);
  }, [step]);

  return (
    <div className="app">
      <header className="app-header">
        <a className="brand" href="/" aria-label="Nimbus Store, inicio">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="9" fill="currentColor" />
            <path d="M9 21V11l7 6 7-6v10" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <span>Nimbus Store</span>
        </a>
        <StepIndicator step={step} />
      </header>

      <main className="app-main">
        {step === 4 ? <PaymentResult /> : <ProductPage />}
      </main>

      {productsLoaded && step === 2 && <CheckoutModal />}
      {productsLoaded && step === 3 && <SummaryBackdrop />}
    </div>
  );
}
