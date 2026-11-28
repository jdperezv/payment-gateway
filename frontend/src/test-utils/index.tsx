import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Provider } from 'react-redux';
import { createStore, type RootState } from '../store';
import { initialCheckoutState, type CheckoutState } from '../store/checkoutSlice';
import type { Fees, Product, Transaction } from '../types';

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'p-1',
  name: 'Parlante portátil Boom',
  description: 'Parlante Bluetooth resistente al agua',
  priceInCents: 15_990_000,
  currency: 'COP',
  stock: 20,
  imageUrl: '/images/products/speaker.svg',
  ...overrides,
});

export const fees: Fees = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 };

export const aTransaction = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 'tx-1',
  reference: 'CHK-123-ABCDEF12',
  productId: 'p-1',
  quantity: 1,
  productAmountInCents: 15_990_000,
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_000_000,
  totalInCents: 17_290_000,
  currency: 'COP',
  status: 'APPROVED',
  cardBrand: 'VISA',
  cardLastFour: '4242',
  statusMessage: null,
  shippingAddress: {
    addressLine: 'Calle 123 # 45-67',
    city: 'Bogota',
    region: 'Cundinamarca',
    country: 'CO',
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

/** Estado de checkout listo para el paso 3 (resumen). */
export const summaryCheckout = (overrides: Partial<CheckoutState> = {}): CheckoutState => ({
  ...initialCheckoutState,
  step: 3,
  productId: 'p-1',
  quantity: 1,
  fees,
  customer: { fullName: 'Ana Gomez', email: 'ana@example.com', phone: '+573001234567' },
  shippingAddress: {
    addressLine: 'Calle 123 # 45-67',
    city: 'Bogota',
    region: 'Cundinamarca',
    country: 'CO',
  },
  card: { brand: 'VISA', lastFour: '4242', cardHolder: 'ANA GOMEZ', expMonth: '08', expYear: '28' },
  ...overrides,
});

export const productsLoaded = (items: Product[] = [aProduct()]): RootState['products'] => ({
  items,
  status: 'succeeded',
  error: null,
});

export function renderWithStore(
  ui: ReactElement,
  preloadedState?: Partial<RootState>,
  options?: Omit<RenderOptions, 'wrapper'>,
) {
  const store = createStore(preloadedState);
  return {
    store,
    ...render(<Provider store={store}>{ui}</Provider>, options),
  };
}

/** Respuesta JSON simulada para `fetch`. */
export const jsonResponse = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  }) as Response;
