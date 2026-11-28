import { aProduct, aTransaction } from '../../__tests__/fixtures';
import { DomainErrors } from '../errors/domain-error';
import { err, ok } from '../shared/result';
import { deliveryFromTransaction } from './delivery';
import { ensureStockAvailable } from './product';
import { calculatePricing, ensurePayable, isFinalStatus } from './transaction';

describe('Product', () => {
  it('accepts a quantity within stock', () => {
    const product = aProduct({ stock: 2 });
    expect(ensureStockAvailable(product, 2)).toEqual(ok(product));
  });

  it('rejects a quantity above stock', () => {
    expect(ensureStockAvailable(aProduct({ stock: 1 }), 3)).toEqual(
      err(DomainErrors.insufficientStock(1, 3)),
    );
  });
});

describe('Transaction', () => {
  it('calculates product + base fee + delivery fee', () => {
    expect(
      calculatePricing({
        unitPriceInCents: 1_000,
        quantity: 3,
        fees: { baseFeeInCents: 200, deliveryFeeInCents: 500 },
      }),
    ).toEqual({
      productAmountInCents: 3_000,
      baseFeeInCents: 200,
      deliveryFeeInCents: 500,
      totalInCents: 3_700,
    });
  });

  it.each([
    ['PENDING', false],
    ['APPROVED', true],
    ['DECLINED', true],
    ['VOIDED', true],
    ['ERROR', true],
  ] as const)('isFinalStatus(%s) = %s', (status, expected) => {
    expect(isFinalStatus(status)).toBe(expected);
  });

  it('allows paying a fresh PENDING transaction', () => {
    const transaction = aTransaction();
    expect(ensurePayable(transaction)).toEqual(ok(transaction));
  });

  it('rejects paying a transaction that is not PENDING', () => {
    const result = ensurePayable(aTransaction({ status: 'APPROVED' }));
    expect(result.isErr() && result.error.code).toBe(
      'INVALID_TRANSACTION_STATE',
    );
  });

  it('rejects paying a transaction already sent to the gateway', () => {
    const result = ensurePayable(
      aTransaction({ gatewayTransactionId: 'gw-1' }),
    );
    expect(result.isErr() && result.error.message).toMatch(/already being/);
  });
});

describe('Delivery', () => {
  it('is built from the transaction shipping address', () => {
    expect(deliveryFromTransaction(aTransaction())).toEqual({
      transactionId: 'tx-1',
      productId: 'product-1',
      customerId: 'customer-1',
      addressLine: 'Calle 123 # 45-67',
      city: 'Bogota',
      region: 'Cundinamarca',
      country: 'CO',
      postalCode: '110111',
      status: 'ASSIGNED',
    });
  });

  it('uses null when there is no postal code', () => {
    const transaction = aTransaction({
      shippingAddress: {
        addressLine: 'Calle 1',
        city: 'Cali',
        region: 'Valle',
        country: 'CO',
      },
    });
    expect(deliveryFromTransaction(transaction).postalCode).toBeNull();
  });
});

describe('DomainErrors', () => {
  it.each([
    [DomainErrors.productNotFound('p'), 'PRODUCT_NOT_FOUND'],
    [DomainErrors.transactionNotFound('t'), 'TRANSACTION_NOT_FOUND'],
    [DomainErrors.invalidInput('x'), 'INVALID_INPUT'],
    [DomainErrors.cardRejected('x'), 'CARD_REJECTED'],
    [DomainErrors.paymentGateway('x'), 'PAYMENT_GATEWAY_ERROR'],
    [DomainErrors.persistence('x'), 'PERSISTENCE_ERROR'],
  ])('builds %o with the right code', (error, code) => {
    expect(error.code).toBe(code);
    expect(error.message).toEqual(expect.any(String));
  });
});
