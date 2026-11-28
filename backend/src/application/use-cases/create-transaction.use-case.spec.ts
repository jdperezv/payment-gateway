import {
  aCustomer,
  aProduct,
  aTransaction,
  checkoutConfig,
  mockCustomers,
  mockProducts,
  mockTransactions,
} from '../../__tests__/fixtures';
import { DomainErrors } from '../../domain/errors/domain-error';
import { err, ok } from '../../domain/shared/result';
import {
  CreateTransactionInput,
  CreateTransactionUseCase,
  MAX_QUANTITY_PER_TRANSACTION,
  generateReference,
} from './create-transaction.use-case';

const input = (
  overrides: Partial<CreateTransactionInput> = {},
): CreateTransactionInput => ({
  productId: 'product-1',
  quantity: 2,
  customer: {
    fullName: 'Ana Gomez',
    email: 'ana@example.com',
    phone: '+573001234567',
  },
  shippingAddress: aTransaction().shippingAddress,
  ...overrides,
});

describe('CreateTransactionUseCase', () => {
  const setup = () => {
    const products = mockProducts();
    const customers = mockCustomers();
    const transactions = mockTransactions();
    const useCase = new CreateTransactionUseCase(
      products,
      customers,
      transactions,
      checkoutConfig,
      () => 'CHK-FIXED',
    );
    return { products, customers, transactions, useCase };
  };

  it('creates a PENDING transaction with product + fees (happy path)', async () => {
    const { products, customers, transactions, useCase } = setup();
    products.findById.mockResolvedValue(ok(aProduct({ priceInCents: 1_000 })));
    customers.upsertByEmail.mockResolvedValue(ok(aCustomer()));
    transactions.create.mockImplementation((tx) =>
      Promise.resolve(ok(aTransaction({ ...tx }))),
    );

    const result = await useCase.execute(input());

    expect(result.isOk()).toBe(true);
    expect(transactions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: 'CHK-FIXED',
        productId: 'product-1',
        customerId: 'customer-1',
        quantity: 2,
        productAmountInCents: 2_000,
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_000_000,
        totalInCents: 1_302_000,
        status: 'PENDING',
        gatewayTransactionId: null,
      }),
    );
  });

  it.each([0, -1, 1.5, MAX_QUANTITY_PER_TRANSACTION + 1])(
    'rejects invalid quantity %p without touching the repositories',
    async (quantity) => {
      const { products, useCase } = setup();

      const result = await useCase.execute(input({ quantity }));

      expect(result.isErr() && result.error.code).toBe('INVALID_INPUT');
      expect(products.findById).not.toHaveBeenCalled();
    },
  );

  it('fails when the product does not exist', async () => {
    const { products, customers, useCase } = setup();
    products.findById.mockResolvedValue(
      err(DomainErrors.productNotFound('product-1')),
    );

    const result = await useCase.execute(input());

    expect(result.isErr() && result.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(customers.upsertByEmail).not.toHaveBeenCalled();
  });

  it('fails when stock is not enough (out of stock)', async () => {
    const { products, customers, transactions, useCase } = setup();
    products.findById.mockResolvedValue(ok(aProduct({ stock: 1 })));

    const result = await useCase.execute(input({ quantity: 2 }));

    expect(result.isErr() && result.error.code).toBe('INSUFFICIENT_STOCK');
    expect(customers.upsertByEmail).not.toHaveBeenCalled();
    expect(transactions.create).not.toHaveBeenCalled();
  });

  it('propagates persistence errors when saving the customer', async () => {
    const { products, customers, transactions, useCase } = setup();
    products.findById.mockResolvedValue(ok(aProduct()));
    customers.upsertByEmail.mockResolvedValue(
      err(DomainErrors.persistence('db down')),
    );

    const result = await useCase.execute(input());

    expect(result.isErr() && result.error.code).toBe('PERSISTENCE_ERROR');
    expect(transactions.create).not.toHaveBeenCalled();
  });
});

describe('generateReference', () => {
  it('produces unique CHK references', () => {
    const first = generateReference();
    const second = generateReference();
    expect(first).toMatch(/^CHK-\d+-[0-9A-F]{8}$/);
    expect(first).not.toBe(second);
  });
});
