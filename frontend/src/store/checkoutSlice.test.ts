import { aProduct, aTransaction, fees, jsonResponse, productsLoaded, summaryCheckout } from '../test-utils';
import { createStore, setupStore } from './index';
import { cardSecretsCleared, cardSecretsSet } from './cardSecretsSlice';
import reducer, {
  checkoutReset,
  fetchFees,
  initialCheckoutState,
  MAX_POLL_ATTEMPTS,
  pollTransaction,
  productSelected,
  stepChanged,
  submitPayment,
  transactionCreated,
} from './checkoutSlice';
import { STORAGE_KEY } from './persistence';
import { fetchProducts } from './productsSlice';
import { selectHasCardSecrets, selectOrderSummary, selectSelectedProduct } from './selectors';

const fetchMock = jest.fn();
const noWait = () => Promise.resolve();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

const secrets = { number: '4242424242424242', cvc: '123' };

const storeAtSummary = (withSecrets = true) => {
  const store = createStore({
    products: productsLoaded(),
    checkout: summaryCheckout(),
  });
  if (withSecrets) {
    store.dispatch(cardSecretsSet(secrets));
  }
  return store;
};

describe('checkout reducers', () => {
  it('selecting a product opens step 2 and clears the previous attempt', () => {
    const state = reducer(
      { ...initialCheckoutState, transaction: aTransaction(), error: 'old', paymentStatus: 'done' },
      productSelected({ productId: 'p-2', quantity: 3 }),
    );
    expect(state).toMatchObject({
      step: 2,
      productId: 'p-2',
      quantity: 3,
      transaction: null,
      error: null,
      paymentStatus: 'idle',
    });
  });

  it('changes step and clears errors', () => {
    expect(reducer({ ...initialCheckoutState, error: 'x' }, stepChanged(3))).toMatchObject({
      step: 3,
      error: null,
    });
  });

  it('stores the created transaction', () => {
    expect(reducer(initialCheckoutState, transactionCreated(aTransaction())).transaction?.id).toBe(
      'tx-1',
    );
  });

  it('reset (step 5) goes back to step 1 keeping contact, address and fees', () => {
    const state = reducer(
      summaryCheckout({ step: 4, transaction: aTransaction(), paymentStatus: 'done' }),
      checkoutReset(),
    );
    expect(state.step).toBe(1);
    expect(state.transaction).toBeNull();
    expect(state.card).toBeNull();
    expect(state.customer?.email).toBe('ana@example.com');
    expect(state.shippingAddress?.city).toBe('Bogota');
    expect(state.fees).toEqual(fees);
  });
});

describe('selectors', () => {
  it('computes product + base fee + delivery fee = total', () => {
    const store = createStore({
      products: productsLoaded([aProduct({ priceInCents: 1_000 })]),
      checkout: summaryCheckout({ quantity: 2 }),
    });
    expect(selectSelectedProduct(store.getState())?.id).toBe('p-1');
    expect(selectOrderSummary(store.getState())).toEqual({
      productAmountInCents: 2_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_000_000,
      totalInCents: 1_302_000,
    });
  });

  it('returns null without product or fees', () => {
    const store = createStore({ checkout: summaryCheckout({ fees: null }) });
    expect(selectSelectedProduct(store.getState())).toBeNull();
    expect(selectOrderSummary(store.getState())).toBeNull();
  });

  it('knows whether the card secrets are in memory', () => {
    const store = storeAtSummary(false);
    expect(selectHasCardSecrets(store.getState())).toBe(false);
    store.dispatch(cardSecretsSet(secrets));
    expect(selectHasCardSecrets(store.getState())).toBe(true);
    store.dispatch(cardSecretsCleared());
    expect(selectHasCardSecrets(store.getState())).toBe(false);
  });
});

describe('fetchProducts / fetchFees', () => {
  it('loads products', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [aProduct()]));
    const store = createStore();

    await store.dispatch(fetchProducts());

    expect(store.getState().products).toEqual(productsLoaded());
  });

  it('stores the error when products fail to load', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    const store = createStore();

    await store.dispatch(fetchProducts());

    expect(store.getState().products.status).toBe('failed');
    expect(store.getState().products.error).toMatch(/conectarnos/);
  });

  it('uses a default message when the error has none', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { message: '' }));
    const store = createStore();

    await store.dispatch(fetchProducts());

    expect(store.getState().products.error).toBe('No pudimos cargar los productos');
  });

  it('loads fees', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, fees));
    const store = createStore();

    await store.dispatch(fetchFees());

    expect(store.getState().checkout.fees).toEqual(fees);
  });
});

describe('submitPayment', () => {
  it('creates the PENDING transaction, pays it and clears the card secrets (approved)', async () => {
    const store = storeAtSummary();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, aTransaction({ status: 'PENDING' })))
      .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'APPROVED' })));

    await store.dispatch(submitPayment());

    const [createCall, payCall] = fetchMock.mock.calls as [string, RequestInit][];
    expect(createCall[0]).toBe('http://api.test/api/transactions');
    expect(JSON.parse(createCall[1].body as string)).toEqual({
      productId: 'p-1',
      quantity: 1,
      customer: summaryCheckout().customer,
      shippingAddress: summaryCheckout().shippingAddress,
    });
    expect(payCall[0]).toBe('http://api.test/api/transactions/tx-1/pay');
    expect(JSON.parse(payCall[1].body as string)).toEqual({
      card: {
        number: '4242424242424242',
        cvc: '123',
        expMonth: '08',
        expYear: '28',
        cardHolder: 'ANA GOMEZ',
      },
      installments: 1,
    });

    const state = store.getState();
    expect(state.checkout).toMatchObject({ step: 4, paymentStatus: 'done' });
    expect(state.checkout.transaction?.status).toBe('APPROVED');
    expect(state.cardSecrets).toBeNull();
  });

  it('goes to polling when the gateway still answers PENDING', async () => {
    const store = storeAtSummary();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, aTransaction({ status: 'PENDING' })))
      .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'PENDING' })));

    await store.dispatch(submitPayment());

    expect(store.getState().checkout).toMatchObject({ step: 4, paymentStatus: 'polling' });
  });

  it('marks processing while the request is in flight', () => {
    const store = storeAtSummary();
    fetchMock.mockReturnValue(new Promise(() => undefined));

    void store.dispatch(submitPayment());

    expect(store.getState().checkout.paymentStatus).toBe('processing');
  });

  it('returns to step 2 when the card is rejected (422)', async () => {
    const store = storeAtSummary();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, aTransaction({ status: 'PENDING' })))
      .mockResolvedValueOnce(
        jsonResponse(422, { error: 'CARD_REJECTED', message: 'The card data was rejected' }),
      );

    await store.dispatch(submitPayment());

    expect(store.getState().checkout).toMatchObject({
      step: 2,
      paymentStatus: 'idle',
      transaction: null,
      error: 'The card data was rejected',
    });
    expect(store.getState().cardSecrets).toBeNull();
  });

  it('stays on the summary with an error when stock ran out (409 on create)', async () => {
    const store = storeAtSummary();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(409, { error: 'INSUFFICIENT_STOCK', message: 'Not enough stock' }),
    );

    await store.dispatch(submitPayment());

    expect(store.getState().checkout).toMatchObject({
      step: 3,
      paymentStatus: 'idle',
      error: 'Not enough stock',
    });
  });

  it('verifies the transaction if the pay request fails after creating it (502)', async () => {
    const store = storeAtSummary();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, aTransaction({ status: 'PENDING' })))
      .mockResolvedValueOnce(jsonResponse(502, { message: 'Payment provider failed' }));

    await store.dispatch(submitPayment());

    expect(store.getState().checkout).toMatchObject({ step: 4, paymentStatus: 'polling' });
  });

  it('asks to re-enter the card when the secrets were lost (page refresh)', async () => {
    const store = storeAtSummary(false);

    await store.dispatch(submitPayment());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.getState().checkout.step).toBe(2);
    expect(store.getState().checkout.error).toMatch(/Vuelve a ingresar/);
  });

  it('handles unexpected non-Error failures', async () => {
    const store = storeAtSummary();
    fetchMock.mockResolvedValueOnce(jsonResponse(201, aTransaction({ status: 'PENDING' })));
    // Una respuesta cuyo `json()` lanza un valor que no es Error.
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () => {
        throw 'boom';
      },
    });

    await store.dispatch(submitPayment());

    expect(store.getState().checkout.error).toBe('Ocurrió un error inesperado');
  });
});

describe('pollTransaction', () => {
  const storeWithPending = () =>
    createStore({
      checkout: summaryCheckout({
        step: 4,
        paymentStatus: 'polling',
        transaction: aTransaction({ status: 'PENDING' }),
      }),
    });

  it('polls until the transaction reaches a final status', async () => {
    const store = storeWithPending();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'PENDING' })))
      .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'DECLINED' })));

    await store.dispatch(pollTransaction({ wait: noWait }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.getState().checkout).toMatchObject({ paymentStatus: 'done', error: null });
    expect(store.getState().checkout.transaction?.status).toBe('DECLINED');
  });

  it('gives up after the max attempts and keeps it as pending verification', async () => {
    const store = storeWithPending();
    fetchMock.mockResolvedValue(jsonResponse(200, aTransaction({ status: 'PENDING' })));

    await store.dispatch(pollTransaction({ wait: noWait }));

    expect(fetchMock).toHaveBeenCalledTimes(MAX_POLL_ATTEMPTS);
    expect(store.getState().checkout.paymentStatus).toBe('failed');
    expect(store.getState().checkout.error).toMatch(/verificación/);
  });

  it('keeps polling through transient network errors', async () => {
    const store = storeWithPending();
    fetchMock
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'APPROVED' })));

    await store.dispatch(pollTransaction({ wait: noWait }));

    expect(store.getState().checkout.transaction?.status).toBe('APPROVED');
  });

  it('stops when the transaction does not exist', async () => {
    const store = storeWithPending();
    fetchMock.mockResolvedValue(
      jsonResponse(404, { error: 'TRANSACTION_NOT_FOUND', message: 'Transaction tx-1 was not found' }),
    );

    await store.dispatch(pollTransaction({ wait: noWait }));

    expect(store.getState().checkout).toMatchObject({
      paymentStatus: 'failed',
      error: 'Transaction tx-1 was not found',
    });
  });

  it('fails when every attempt errors out', async () => {
    const store = storeWithPending();
    fetchMock.mockRejectedValue(new TypeError('offline'));

    await store.dispatch(pollTransaction({ wait: noWait }));

    expect(store.getState().checkout.error).toMatch(/No pudimos confirmar/);
  });

  it('fails without a transaction to verify', async () => {
    const store = createStore();

    await store.dispatch(pollTransaction({ wait: noWait }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(store.getState().checkout.error).toMatch(/No encontramos/);
  });

  it('waits between attempts with a real timer by default', async () => {
    jest.useFakeTimers();
    try {
      const store = storeWithPending();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'PENDING' })))
        .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'APPROVED' })));

      const done = store.dispatch(pollTransaction());
      await jest.advanceTimersByTimeAsync(2_000);
      await done;

      expect(store.getState().checkout.transaction?.status).toBe('APPROVED');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('setupStore', () => {
  it('hydrates the checkout from localStorage', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(summaryCheckout()));
    expect(setupStore().getState().checkout.step).toBe(3);
  });

  it('starts empty when nothing is stored', () => {
    expect(setupStore().getState().checkout).toEqual(initialCheckoutState);
  });
});
