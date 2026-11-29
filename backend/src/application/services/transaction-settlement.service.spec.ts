import {
  aProduct,
  aTransaction,
  fakeUnitOfWork,
  mockDeliveries,
  mockGateway,
  mockProducts,
  mockSalesMetrics,
  mockTransactions,
} from '../../__tests__/fixtures';
import { DomainErrors } from '../../domain/errors/domain-error';
import { GatewayPayment } from '../../domain/ports/payment-gateway.port';
import { TransactionChanges } from '../../domain/ports/transaction.repository.port';
import { err, ok } from '../../domain/shared/result';
import {
  STOCK_EXHAUSTED_AFTER_APPROVAL_MESSAGE,
  TransactionSettlementService,
} from './transaction-settlement.service';

const payment = (status: GatewayPayment['status']): GatewayPayment => ({
  id: 'gw-1',
  status,
  statusMessage: status === 'DECLINED' ? 'Rechazada' : null,
});

describe('TransactionSettlementService', () => {
  const setup = () => {
    const transactions = mockTransactions();
    const gateway = mockGateway();
    const txRepos = {
      products: mockProducts(),
      transactions: mockTransactions(),
      deliveries: mockDeliveries(),
    };
    const unitOfWork = fakeUnitOfWork(txRepos);
    const products = mockProducts();
    products.findById.mockResolvedValue(ok(aProduct()));
    const salesMetrics = mockSalesMetrics();
    const service = new TransactionSettlementService(
      transactions,
      gateway,
      unitOfWork,
      products,
      salesMetrics,
    );

    const echoUpdate = (_id: string, changes: TransactionChanges) =>
      Promise.resolve(ok(aTransaction(changes)));
    transactions.update.mockImplementation(echoUpdate);
    txRepos.transactions.update.mockImplementation(echoUpdate);
    txRepos.products.decrementStock.mockResolvedValue(
      ok(aProduct({ stock: 9 })),
    );
    txRepos.deliveries.create.mockImplementation((delivery) =>
      Promise.resolve(ok({ id: 'delivery-1', ...delivery })),
    );

    return {
      transactions,
      gateway,
      txRepos,
      unitOfWork,
      products,
      salesMetrics,
      service,
    };
  };

  describe('sales metrics', () => {
    it('publishes an approved sale with the product name', async () => {
      const { service, salesMetrics } = setup();

      // Se publica la transacción tal como quedó guardada (la que devuelve el update).
      await service.settle(aTransaction(), payment('APPROVED'));

      expect(salesMetrics.recordSettlement).toHaveBeenCalledWith({
        reference: 'CHK-REF-1',
        status: 'APPROVED',
        productId: 'product-1',
        productName: 'Parlante',
        quantity: 1,
        totalInCents: 17_290_000,
        currency: 'COP',
        cardBrand: null,
      });
    });

    it('publishes declined sales too', async () => {
      const { service, salesMetrics } = setup();

      await service.settle(aTransaction(), payment('DECLINED'));

      expect(salesMetrics.recordSettlement).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'DECLINED' }),
      );
    });

    it('falls back to the product id when the product cannot be read', async () => {
      const { service, salesMetrics, products } = setup();
      products.findById.mockResolvedValue(
        err(DomainErrors.persistence('db down')),
      );

      await service.settle(aTransaction(), payment('DECLINED'));

      expect(salesMetrics.recordSettlement).toHaveBeenCalledWith(
        expect.objectContaining({ productName: 'product-1' }),
      );
    });

    it('does not publish while the payment is still PENDING', async () => {
      const { service, salesMetrics } = setup();

      await service.settle(aTransaction(), payment('PENDING'));

      expect(salesMetrics.recordSettlement).not.toHaveBeenCalled();
    });

    it('does not publish when the settlement fails', async () => {
      const { service, salesMetrics, txRepos } = setup();
      txRepos.deliveries.create.mockResolvedValue(
        err(DomainErrors.persistence('insert failed')),
      );

      await service.settle(aTransaction(), payment('APPROVED'));

      expect(salesMetrics.recordSettlement).not.toHaveBeenCalled();
    });

    it('never publishes a transaction that stayed PENDING', async () => {
      const { service, salesMetrics, transactions } = setup();
      transactions.update.mockResolvedValue(ok(aTransaction()));

      await service.settle(aTransaction(), payment('ERROR'));

      expect(salesMetrics.recordSettlement).not.toHaveBeenCalled();
    });
  });

  describe('settle', () => {
    it('leaves a PENDING payment untouched', async () => {
      const { service, transactions, unitOfWork } = setup();
      const pending = aTransaction();

      await expect(
        service.settle(pending, payment('PENDING')),
      ).resolves.toEqual(ok(pending));
      expect(transactions.update).not.toHaveBeenCalled();
      expect(unitOfWork.run).not.toHaveBeenCalled();
    });

    it('APPROVED: decrements stock, approves and assigns the delivery atomically', async () => {
      const { service, txRepos, unitOfWork } = setup();

      const result = await service.settle(
        aTransaction({ quantity: 2 }),
        payment('APPROVED'),
      );

      expect(result.isOk() && result.value.status).toBe('APPROVED');
      expect(unitOfWork.run).toHaveBeenCalledTimes(1);
      expect(txRepos.products.decrementStock).toHaveBeenCalledWith(
        'product-1',
        2,
      );
      expect(txRepos.transactions.update).toHaveBeenCalledWith('tx-1', {
        status: 'APPROVED',
        statusMessage: null,
      });
      expect(txRepos.deliveries.create).toHaveBeenCalledWith(
        expect.objectContaining({ transactionId: 'tx-1', status: 'ASSIGNED' }),
      );
    });

    it.each(['DECLINED', 'VOIDED', 'ERROR'] as const)(
      '%s: only updates the status and never touches stock',
      async (status) => {
        const { service, transactions, txRepos } = setup();

        const result = await service.settle(aTransaction(), payment(status));

        expect(result.isOk() && result.value.status).toBe(status);
        expect(transactions.update).toHaveBeenCalledWith('tx-1', {
          status,
          statusMessage: payment(status).statusMessage,
        });
        expect(txRepos.products.decrementStock).not.toHaveBeenCalled();
      },
    );

    it('marks ERROR when stock ran out between approval and settlement', async () => {
      const { service, txRepos, transactions } = setup();
      txRepos.products.decrementStock.mockResolvedValue(
        err(DomainErrors.insufficientStock(0, 1)),
      );

      const result = await service.settle(aTransaction(), payment('APPROVED'));

      expect(result.isOk() && result.value.status).toBe('ERROR');
      expect(transactions.update).toHaveBeenCalledWith('tx-1', {
        status: 'ERROR',
        statusMessage: STOCK_EXHAUSTED_AFTER_APPROVAL_MESSAGE,
      });
      expect(txRepos.deliveries.create).not.toHaveBeenCalled();
    });

    it('propagates other persistence errors during settlement', async () => {
      const { service, txRepos } = setup();
      txRepos.deliveries.create.mockResolvedValue(
        err(DomainErrors.persistence('insert failed')),
      );

      const result = await service.settle(aTransaction(), payment('APPROVED'));

      expect(result.isErr() && result.error.code).toBe('PERSISTENCE_ERROR');
    });
  });

  describe('syncWithGateway', () => {
    it('does nothing for final transactions', async () => {
      const { service, gateway } = setup();
      const approved = aTransaction({
        status: 'APPROVED',
        gatewayTransactionId: 'gw-1',
      });

      await expect(service.syncWithGateway(approved)).resolves.toEqual(
        ok(approved),
      );
      expect(gateway.getPayment).not.toHaveBeenCalled();
    });

    it('does nothing for PENDING transactions not sent to the gateway yet', async () => {
      const { service, gateway } = setup();

      await service.syncWithGateway(aTransaction());

      expect(gateway.getPayment).not.toHaveBeenCalled();
    });

    it('settles with the latest gateway status', async () => {
      const { service, gateway } = setup();
      gateway.getPayment.mockResolvedValue(ok(payment('DECLINED')));

      const result = await service.syncWithGateway(
        aTransaction({ gatewayTransactionId: 'gw-1' }),
      );

      expect(gateway.getPayment).toHaveBeenCalledWith('gw-1');
      expect(result.isOk() && result.value.status).toBe('DECLINED');
    });

    it('returns the stored transaction when the gateway is unavailable', async () => {
      const { service, gateway } = setup();
      const pending = aTransaction({ gatewayTransactionId: 'gw-1' });
      gateway.getPayment.mockResolvedValue(
        err(DomainErrors.paymentGateway('down')),
      );

      await expect(service.syncWithGateway(pending)).resolves.toEqual(
        ok(pending),
      );
    });

    it('propagates non-gateway errors', async () => {
      const { service, gateway, transactions } = setup();
      gateway.getPayment.mockResolvedValue(ok(payment('DECLINED')));
      transactions.update.mockResolvedValue(
        err(DomainErrors.persistence('db')),
      );

      const result = await service.syncWithGateway(
        aTransaction({ gatewayTransactionId: 'gw-1' }),
      );

      expect(result.isErr() && result.error.code).toBe('PERSISTENCE_ERROR');
    });
  });
});
