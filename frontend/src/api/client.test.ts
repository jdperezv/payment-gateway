import { jsonResponse } from '../test-utils';
import { checkoutApi } from './checkoutApi';
import { API_URL, ApiError, request } from './client';

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

describe('request', () => {
  it('uses the API URL injected at build time', () => {
    expect(API_URL).toBe('http://api.test/api');
  });

  it('performs a GET and returns the JSON body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [{ id: 1 }]));

    await expect(request('/products')).resolves.toEqual([{ id: 1 }]);
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/products', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      body: undefined,
    });
  });

  it('sends a JSON body on POST', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { ok: true }));

    await request('/transactions', { method: 'POST', body: { a: 1 } });

    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/transactions', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('throws ApiError with the backend error code and message', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, { error: 'INSUFFICIENT_STOCK', message: 'Not enough stock' }),
    );

    await expect(request('/transactions')).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'INSUFFICIENT_STOCK',
      message: 'Not enough stock',
    });
  });

  it('joins validation messages', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { message: ['a is bad', 'b is bad'] }));

    await expect(request('/x')).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      message: 'a is bad. b is bad',
    });
  });

  it('handles error responses without a JSON body', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: () => Promise.reject(new SyntaxError('no json')),
    });

    await expect(request('/x')).rejects.toMatchObject({
      status: 502,
      message: 'Unexpected error',
    });
  });

  it('throws a friendly network error when fetch fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('checkoutApi', () => {
  beforeEach(() => fetchMock.mockResolvedValue(jsonResponse(200, {})));

  it.each([
    ['getProducts', () => checkoutApi.getProducts(), '/products', 'GET'],
    ['getFees', () => checkoutApi.getFees(), '/checkout/fees', 'GET'],
    ['getTransaction', () => checkoutApi.getTransaction('tx 1'), '/transactions/tx%201', 'GET'],
    [
      'createTransaction',
      () =>
        checkoutApi.createTransaction({
          productId: 'p',
          quantity: 1,
          customer: { fullName: 'A', email: 'a@b.co', phone: '1234567' },
          shippingAddress: { addressLine: 'x', city: 'y', region: 'z', country: 'CO' },
        }),
      '/transactions',
      'POST',
    ],
    [
      'payTransaction',
      () =>
        checkoutApi.payTransaction('tx-1', {
          installments: 1,
          card: { number: '4242', cvc: '123', expMonth: '08', expYear: '28', cardHolder: 'A' },
        }),
      '/transactions/tx-1/pay',
      'POST',
    ],
  ])('%s calls %s', async (_name, call, path, method) => {
    await call();
    expect(fetchMock).toHaveBeenCalledWith(
      `http://api.test/api${path}`,
      expect.objectContaining({ method }),
    );
  });
});
