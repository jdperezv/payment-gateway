import {
  aCustomer,
  aProduct,
  aTransaction,
  checkoutConfig,
  mockCustomers,
  mockGateway,
  mockProducts,
  mockTransactions,
} from '../../__tests__/fixtures';
import { DomainErrors } from '../../domain/errors/domain-error';
import { GatewayPayment } from '../../domain/ports/payment-gateway.port';
import { TransactionChanges } from '../../domain/ports/transaction.repository.port';
import { err, ok } from '../../domain/shared/result';
import { TransactionSettlementService } from '../services/transaction-settlement.service';
import {
  ProcessPaymentInput,
  ProcessPaymentUseCase,
} from './process-payment.use-case';

const input: ProcessPaymentInput = {
  transactionId: 'tx-1',
  installments: 1,
  card: {
    number: '4242424242424242',
    cvc: '123',
    expMonth: '08',
    expYear: '28',
    cardHolder: 'ANA GOMEZ',
  },
};

const payment = (overrides: Partial<GatewayPayment> = {}): GatewayPayment => ({
  id: 'gw-1',
  status: 'PENDING',
  statusMessage: null,
  ...overrides,
});

describe('ProcessPaymentUseCase', () => {
  const setup = () => {
    const transactions = mockTransactions();
    const products = mockProducts();
    const customers = mockCustomers();
    const gateway = mockGateway();
    const settlement = {
      settle: jest.fn(),
    } as unknown as jest.Mocked<TransactionSettlementService>;
    const sleep = jest.fn().mockResolvedValue(undefined);
    const useCase = new ProcessPaymentUseCase(
      transactions,
      products,
      customers,
      gateway,
      settlement,
      checkoutConfig,
      sleep,
    );

    // Camino feliz por defecto
    transactions.findById.mockResolvedValue(ok(aTransaction()));
    products.findById.mockResolvedValue(ok(aProduct()));
    customers.findById.mockResolvedValue(ok(aCustomer()));
    gateway.tokenizeCard.mockResolvedValue(
      ok({ token: 'tok_1', brand: 'VISA', lastFour: '4242' }),
    );
    gateway.createPayment.mockResolvedValue(ok(payment()));
    gateway.getPayment.mockResolvedValue(ok(payment({ status: 'APPROVED' })));
    transactions.update.mockImplementation(
      (_id: string, changes: TransactionChanges) =>
        Promise.resolve(ok(aTransaction(changes))),
    );
    settlement.settle.mockImplementation((tx, gw) =>
      Promise.resolve(ok(aTransaction({ ...tx, status: gw.status }))),
    );

    return {
      transactions,
      products,
      customers,
      gateway,
      settlement,
      sleep,
      useCase,
    };
  };

  it('tokenizes, charges, waits for the result and settles (happy path)', async () => {
    const { gateway, transactions, settlement, sleep, useCase } = setup();

    const result = await useCase.execute(input);

    expect(result.isOk() && result.value.status).toBe('APPROVED');
    expect(gateway.tokenizeCard).toHaveBeenCalledWith(input.card);
    expect(gateway.createPayment).toHaveBeenCalledWith({
      reference: 'CHK-REF-1',
      amountInCents: 17_290_000,
      currency: 'COP',
      customerEmail: 'ana@example.com',
      cardToken: 'tok_1',
      installments: 1,
    });
    expect(transactions.update).toHaveBeenCalledWith('tx-1', {
      gatewayTransactionId: 'gw-1',
      cardBrand: 'VISA',
      cardLastFour: '4242',
    });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(settlement.settle).toHaveBeenCalledWith(
      expect.objectContaining({ gatewayTransactionId: 'gw-1' }),
      payment({ status: 'APPROVED' }),
    );
  });

  it('settles a DECLINED payment from the gateway', async () => {
    const { gateway, useCase } = setup();
    gateway.getPayment.mockResolvedValue(ok(payment({ status: 'DECLINED' })));

    const result = await useCase.execute(input);

    expect(result.isOk() && result.value.status).toBe('DECLINED');
  });

  it('skips polling when the gateway answers with a final status right away', async () => {
    const { gateway, sleep, useCase } = setup();
    gateway.createPayment.mockResolvedValue(
      ok(payment({ status: 'APPROVED' })),
    );

    await useCase.execute(input);

    expect(sleep).not.toHaveBeenCalled();
    expect(gateway.getPayment).not.toHaveBeenCalled();
  });

  it('stops polling after maxAttempts and leaves the payment PENDING', async () => {
    const { gateway, settlement, useCase } = setup();
    gateway.getPayment.mockResolvedValue(ok(payment()));

    await useCase.execute(input);

    expect(gateway.getPayment).toHaveBeenCalledTimes(
      checkoutConfig.paymentPolling.maxAttempts,
    );
    expect(settlement.settle).toHaveBeenCalledWith(
      expect.anything(),
      payment(),
    );
  });

  it('keeps the last known status if polling hits an HTTP error', async () => {
    const { gateway, settlement, useCase } = setup();
    gateway.getPayment.mockResolvedValue(
      err(DomainErrors.paymentGateway('timeout')),
    );

    await useCase.execute(input);

    expect(gateway.getPayment).toHaveBeenCalledTimes(1);
    expect(settlement.settle).toHaveBeenCalledWith(
      expect.anything(),
      payment(),
    );
  });

  it('rejects a transaction that was already processed', async () => {
    const { transactions, gateway, useCase } = setup();
    transactions.findById.mockResolvedValue(
      ok(aTransaction({ status: 'APPROVED' })),
    );

    const result = await useCase.execute(input);

    expect(result.isErr() && result.error.code).toBe(
      'INVALID_TRANSACTION_STATE',
    );
    expect(gateway.tokenizeCard).not.toHaveBeenCalled();
  });

  it('fails when the product is out of stock before charging', async () => {
    const { products, gateway, useCase } = setup();
    products.findById.mockResolvedValue(ok(aProduct({ stock: 0 })));

    const result = await useCase.execute(input);

    expect(result.isErr() && result.error.code).toBe('INSUFFICIENT_STOCK');
    expect(gateway.tokenizeCard).not.toHaveBeenCalled();
  });

  it('returns CARD_REJECTED and keeps the transaction PENDING when tokenization fails', async () => {
    const { gateway, transactions, useCase } = setup();
    gateway.tokenizeCard.mockResolvedValue(
      err(DomainErrors.cardRejected('bad card')),
    );

    const result = await useCase.execute(input);

    expect(result.isErr() && result.error.code).toBe('CARD_REJECTED');
    expect(gateway.createPayment).not.toHaveBeenCalled();
    expect(transactions.update).not.toHaveBeenCalled();
  });

  it('marks the transaction as ERROR when the gateway cannot create the payment', async () => {
    const { gateway, transactions, settlement, useCase } = setup();
    gateway.createPayment.mockResolvedValue(
      err(
        DomainErrors.paymentGateway(
          'Payment provider failed to create transaction',
        ),
      ),
    );

    const result = await useCase.execute(input);

    expect(result.isErr() && result.error.code).toBe('PAYMENT_GATEWAY_ERROR');
    expect(transactions.update).toHaveBeenCalledWith('tx-1', {
      status: 'ERROR',
      statusMessage: 'Payment provider failed to create transaction',
    });
    expect(settlement.settle).not.toHaveBeenCalled();
  });

  it('propagates not found transactions', async () => {
    const { transactions, useCase } = setup();
    transactions.findById.mockResolvedValue(
      err(DomainErrors.transactionNotFound('tx-1')),
    );

    const result = await useCase.execute(input);

    expect(result.isErr() && result.error.code).toBe('TRANSACTION_NOT_FOUND');
  });

  it('uses a real timer by default', async () => {
    jest.useFakeTimers();
    try {
      const { transactions, products, customers, gateway, settlement } =
        setup();
      const useCase = new ProcessPaymentUseCase(
        transactions,
        products,
        customers,
        gateway,
        settlement,
        {
          ...checkoutConfig,
          paymentPolling: { maxAttempts: 1, intervalMs: 50 },
        },
      );
      const promise = useCase.execute(input);
      await jest.advanceTimersByTimeAsync(50);
      const result = await promise;
      expect(result.isOk()).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
});
