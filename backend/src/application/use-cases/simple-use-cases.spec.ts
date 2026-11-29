import {
  aProduct,
  aTransaction,
  checkoutConfig,
  mockGateway,
  mockProducts,
  mockSalesMetrics,
  mockTransactions,
} from '../../__tests__/fixtures';
import { DomainErrors } from '../../domain/errors/domain-error';
import { err, ok } from '../../domain/shared/result';
import { TransactionSettlementService } from '../services/transaction-settlement.service';
import { GetCheckoutFeesUseCase } from './get-checkout-fees.use-case';
import { GetProductByIdUseCase } from './get-product-by-id.use-case';
import { GetProductsUseCase } from './get-products.use-case';
import { GetTransactionUseCase } from './get-transaction.use-case';

describe('GetProductsUseCase', () => {
  it('returns the products from the repository', async () => {
    const products = mockProducts();
    products.findAll.mockResolvedValue(ok([aProduct()]));

    await expect(new GetProductsUseCase(products).execute()).resolves.toEqual(
      ok([aProduct()]),
    );
  });
});

describe('GetProductByIdUseCase', () => {
  it('returns the product', async () => {
    const products = mockProducts();
    products.findById.mockResolvedValue(ok(aProduct()));

    await expect(
      new GetProductByIdUseCase(products).execute('product-1'),
    ).resolves.toEqual(ok(aProduct()));
    expect(products.findById).toHaveBeenCalledWith('product-1');
  });

  it('propagates not found', async () => {
    const products = mockProducts();
    products.findById.mockResolvedValue(err(DomainErrors.productNotFound('x')));

    const result = await new GetProductByIdUseCase(products).execute('x');
    expect(result.isErr() && result.error.code).toBe('PRODUCT_NOT_FOUND');
  });
});

describe('GetCheckoutFeesUseCase', () => {
  it('returns the configured fees', () => {
    expect(new GetCheckoutFeesUseCase(checkoutConfig).execute()).toEqual(
      ok(checkoutConfig.fees),
    );
  });
});

describe('GetTransactionUseCase', () => {
  const setup = () => {
    const transactions = mockTransactions();
    const settlement = {
      syncWithGateway: jest.fn(),
    } as unknown as jest.Mocked<TransactionSettlementService>;
    return {
      transactions,
      settlement,
      useCase: new GetTransactionUseCase(transactions, settlement),
    };
  };

  it('syncs the transaction with the gateway before returning it', async () => {
    const { transactions, settlement, useCase } = setup();
    const pending = aTransaction({ gatewayTransactionId: 'gw-1' });
    const approved = aTransaction({ status: 'APPROVED' });
    transactions.findById.mockResolvedValue(ok(pending));
    settlement.syncWithGateway.mockResolvedValue(ok(approved));

    await expect(useCase.execute('tx-1')).resolves.toEqual(ok(approved));
    expect(settlement.syncWithGateway).toHaveBeenCalledWith(pending);
  });

  it('returns not found without syncing', async () => {
    const { transactions, settlement, useCase } = setup();
    transactions.findById.mockResolvedValue(
      err(DomainErrors.transactionNotFound('tx-x')),
    );

    const result = await useCase.execute('tx-x');
    expect(result.isErr() && result.error.code).toBe('TRANSACTION_NOT_FOUND');
    expect(settlement.syncWithGateway).not.toHaveBeenCalled();
  });

  it('works with a real settlement service for non-pending transactions', async () => {
    const transactions = mockTransactions();
    const gateway = mockGateway();
    const settlement = new TransactionSettlementService(
      transactions,
      gateway,
      { run: jest.fn() },
      mockProducts(),
      mockSalesMetrics(),
    );
    const approved = aTransaction({ status: 'APPROVED' });
    transactions.findById.mockResolvedValue(ok(approved));

    await expect(
      new GetTransactionUseCase(transactions, settlement).execute('tx-1'),
    ).resolves.toEqual(ok(approved));
    expect(gateway.getPayment).not.toHaveBeenCalled();
  });
});
