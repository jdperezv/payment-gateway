import { aTransaction, summaryCheckout } from '../test-utils';
import { createStore } from './index';
import { cardSecretsSet } from './cardSecretsSlice';
import { detailsSubmitted, initialCheckoutState, stepChanged } from './checkoutSlice';
import {
  STORAGE_KEY,
  loadCheckoutState,
  saveCheckoutState,
} from './persistence';

describe('loadCheckoutState', () => {
  it('returns undefined when nothing is stored', () => {
    expect(loadCheckoutState()).toBeUndefined();
  });

  it('restores a stored checkout merged over the defaults', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ step: 2, productId: 'p-1' }));

    expect(loadCheckoutState()).toEqual({
      ...initialCheckoutState,
      step: 2,
      productId: 'p-1',
    });
  });

  it('ignores corrupted or invalid data', () => {
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(loadCheckoutState()).toBeUndefined();

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ step: 9 }));
    expect(loadCheckoutState()).toBeUndefined();
  });

  it('resumes an interrupted payment by polling the transaction', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        summaryCheckout({ paymentStatus: 'processing', transaction: aTransaction({ status: 'PENDING' }) }),
      ),
    );

    expect(loadCheckoutState()).toMatchObject({ step: 4, paymentStatus: 'polling' });
  });

  it('goes back to idle if the payment was interrupted before creating the transaction', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(summaryCheckout({ paymentStatus: 'processing' })),
    );

    expect(loadCheckoutState()).toMatchObject({ step: 3, paymentStatus: 'idle' });
  });

  it('returns undefined when storage is unavailable', () => {
    expect(loadCheckoutState(undefined)).toBeUndefined();
  });
});

describe('saveCheckoutState', () => {
  it('writes the checkout state', () => {
    saveCheckoutState(summaryCheckout());
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({ step: 3 });
  });

  it('swallows storage errors (private mode, quota exceeded)', () => {
    const storage = {
      setItem: jest.fn(() => {
        throw new Error('QuotaExceededError');
      }),
    };
    expect(() => saveCheckoutState(summaryCheckout(), storage)).not.toThrow();
  });
});

describe('persistence middleware', () => {
  it('persists checkout changes but never the full card number or CVC', () => {
    const store = createStore();

    store.dispatch(cardSecretsSet({ number: '4242424242424242', cvc: '123' }));
    store.dispatch(
      detailsSubmitted({
        customer: { fullName: 'Ana', email: 'ana@example.com', phone: '3001234567' },
        shippingAddress: { addressLine: 'Calle 1', city: 'Bogota', region: 'Cund', country: 'CO' },
        card: { brand: 'VISA', lastFour: '4242', cardHolder: 'ANA', expMonth: '08', expYear: '28' },
        installments: 1,
      }),
    );

    const raw = localStorage.getItem(STORAGE_KEY) ?? '';
    expect(JSON.parse(raw)).toMatchObject({ step: 3, card: { lastFour: '4242' } });
    expect(raw).not.toContain('4242424242424242');
    expect(raw).not.toContain('cvc');
  });

  it('does not write when the checkout slice did not change', () => {
    const store = createStore();
    const setItem = jest.spyOn(Storage.prototype, 'setItem');

    store.dispatch(cardSecretsSet({ number: '4242424242424242', cvc: '123' }));
    expect(setItem).not.toHaveBeenCalled();

    store.dispatch(stepChanged(2));
    expect(setItem).toHaveBeenCalledTimes(1);
    setItem.mockRestore();
  });
});
