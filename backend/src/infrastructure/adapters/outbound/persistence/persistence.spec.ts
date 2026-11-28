import { DataSource, EntityManager } from 'typeorm';
import { aTransaction } from '../../../../__tests__/fixtures';
import { DomainErrors } from '../../../../domain/errors/domain-error';
import { err, ok } from '../../../../domain/shared/result';
import { CustomerOrmEntity } from './entities/customer.orm-entity';
import { DeliveryOrmEntity } from './entities/delivery.orm-entity';
import { ProductOrmEntity } from './entities/product.orm-entity';
import { TransactionOrmEntity } from './entities/transaction.orm-entity';
import { attempt, attemptFound } from './persistence-utils';
import { TypeOrmCustomerRepository } from './repositories/typeorm-customer.repository';
import { TypeOrmDeliveryRepository } from './repositories/typeorm-delivery.repository';
import { TypeOrmProductRepository } from './repositories/typeorm-product.repository';
import { TypeOrmTransactionRepository } from './repositories/typeorm-transaction.repository';
import { TypeOrmUnitOfWork } from './typeorm-unit-of-work';

type RepoMock = {
  find: jest.Mock;
  findOneBy: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  update: jest.Mock;
  upsert: jest.Mock;
  createQueryBuilder: jest.Mock;
};

const repoMock = (): RepoMock => ({
  find: jest.fn(),
  findOneBy: jest.fn(),
  save: jest.fn(),
  create: jest.fn((value: unknown) => value),
  update: jest.fn(),
  upsert: jest.fn(),
  createQueryBuilder: jest.fn(),
});

const managerWith = (repo: RepoMock) =>
  ({ getRepository: jest.fn(() => repo) }) as unknown as EntityManager;

const productRow = (
  overrides: Partial<ProductOrmEntity> = {},
): ProductOrmEntity => ({
  id: 'product-1',
  name: 'Parlante',
  description: 'Bluetooth',
  priceInCents: 1000,
  currency: 'COP',
  stock: 5,
  imageUrl: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const silenceLogger = () =>
  jest.spyOn(console, 'error').mockImplementation(() => undefined);

beforeAll(() => {
  // El Logger de Nest escribe en stdout/stderr; se silencia en las pruebas de error.
  jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterAll(() => jest.restoreAllMocks());

describe('persistence utils', () => {
  it('attempt wraps success in Ok', async () => {
    await expect(attempt(() => Promise.resolve(1))).resolves.toEqual(ok(1));
  });

  it('attempt converts thrown errors into PERSISTENCE_ERROR', async () => {
    silenceLogger();
    const result = await attempt(() => Promise.reject(new Error('db down')));
    expect(result.isErr() && result.error.code).toBe('PERSISTENCE_ERROR');
  });

  it('attempt handles non-Error throws', async () => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- se prueba justamente un throw que no es Error
    const result = await attempt(() => Promise.reject('plain string'));
    expect(result.isErr()).toBe(true);
  });

  it('attemptFound returns the not found error for null', async () => {
    const result = await attemptFound(
      () => Promise.resolve(null),
      () => DomainErrors.productNotFound('x'),
    );
    expect(result).toEqual(err(DomainErrors.productNotFound('x')));
  });
});

describe('TypeOrmProductRepository', () => {
  it('lists products mapped to the domain', async () => {
    const repo = repoMock();
    repo.find.mockResolvedValue([productRow()]);

    const result = await new TypeOrmProductRepository(
      managerWith(repo),
    ).findAll();

    expect(result.isOk() && result.value[0]).toEqual({
      id: 'product-1',
      name: 'Parlante',
      description: 'Bluetooth',
      priceInCents: 1000,
      currency: 'COP',
      stock: 5,
      imageUrl: null,
    });
    expect(repo.find).toHaveBeenCalledWith({ order: { name: 'ASC' } });
  });

  it('returns PRODUCT_NOT_FOUND when missing', async () => {
    const repo = repoMock();
    repo.findOneBy.mockResolvedValue(null);

    const result = await new TypeOrmProductRepository(
      managerWith(repo),
    ).findById('x');

    expect(result.isErr() && result.error.code).toBe('PRODUCT_NOT_FOUND');
  });

  describe('decrementStock', () => {
    const withUpdate = (affected: number, current: ProductOrmEntity | null) => {
      const repo = repoMock();
      const qb = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected }),
      };
      repo.createQueryBuilder.mockReturnValue(qb);
      repo.findOneBy.mockResolvedValue(current);
      return { repo, qb };
    };

    it('decrements atomically with a conditional update', async () => {
      const { repo, qb } = withUpdate(1, productRow({ stock: 4 }));

      const result = await new TypeOrmProductRepository(
        managerWith(repo),
      ).decrementStock('product-1', 1);

      expect(result.isOk() && result.value.stock).toBe(4);
      expect(qb.where).toHaveBeenCalledWith('id = :id AND stock >= :quantity', {
        id: 'product-1',
        quantity: 1,
      });
      const setArg = qb.set.mock.calls[0][0] as { stock: () => string };
      expect(setArg.stock()).toBe('stock - :quantity');
    });

    it('returns INSUFFICIENT_STOCK when no row was updated', async () => {
      const { repo } = withUpdate(0, productRow({ stock: 0 }));

      const result = await new TypeOrmProductRepository(
        managerWith(repo),
      ).decrementStock('product-1', 1);

      expect(result.isErr() && result.error.code).toBe('INSUFFICIENT_STOCK');
    });

    it('returns PRODUCT_NOT_FOUND when the product does not exist', async () => {
      const { repo } = withUpdate(0, null);

      const result = await new TypeOrmProductRepository(
        managerWith(repo),
      ).decrementStock('missing', 1);

      expect(result.isErr() && result.error.code).toBe('PRODUCT_NOT_FOUND');
    });
  });
});

describe('TypeOrmCustomerRepository', () => {
  const row: CustomerOrmEntity = {
    id: 'customer-1',
    fullName: 'Ana',
    email: 'ana@example.com',
    phone: '+573001234567',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it('upserts by normalized email and returns the stored customer', async () => {
    const repo = repoMock();
    repo.upsert.mockResolvedValue(undefined);
    repo.findOneBy.mockResolvedValue(row);

    const result = await new TypeOrmCustomerRepository(
      managerWith(repo),
    ).upsertByEmail({
      fullName: 'Ana',
      email: '  ANA@Example.com ',
      phone: '+573001234567',
    });

    expect(repo.upsert).toHaveBeenCalledWith(
      { fullName: 'Ana', email: 'ana@example.com', phone: '+573001234567' },
      ['email'],
    );
    expect(result.isOk() && result.value.id).toBe('customer-1');
  });

  it('fails if the customer cannot be read back after the upsert', async () => {
    const repo = repoMock();
    repo.upsert.mockResolvedValue(undefined);
    repo.findOneBy.mockResolvedValue(null);

    const result = await new TypeOrmCustomerRepository(
      managerWith(repo),
    ).upsertByEmail({
      fullName: 'Ana',
      email: 'ana@example.com',
      phone: '+573001234567',
    });

    expect(result.isErr() && result.error.message).toBe(
      'Customer could not be saved',
    );
  });

  it('finds by id and fails when missing', async () => {
    const repo = repoMock();
    repo.findOneBy.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    const customers = new TypeOrmCustomerRepository(managerWith(repo));

    expect((await customers.findById('customer-1')).isOk()).toBe(true);
    const missing = await customers.findById('x');
    expect(missing.isErr() && missing.error.code).toBe('PERSISTENCE_ERROR');
  });
});

describe('TypeOrmTransactionRepository', () => {
  const row = { ...aTransaction() } as TransactionOrmEntity;

  it('creates and reloads the transaction', async () => {
    const repo = repoMock();
    repo.save.mockResolvedValue({ id: 'tx-1' });
    repo.findOneBy.mockResolvedValue(row);
    const { id: _id, createdAt: _c, updatedAt: _u, ...newTx } = aTransaction();

    const result = await new TypeOrmTransactionRepository(
      managerWith(repo),
    ).create(newTx);

    expect(repo.create).toHaveBeenCalledWith(newTx);
    expect(result.isOk() && result.value).toEqual(aTransaction());
  });

  it('updates and reloads the transaction', async () => {
    const repo = repoMock();
    repo.update.mockResolvedValue({ affected: 1 });
    repo.findOneBy.mockResolvedValue({ ...row, status: 'APPROVED' });

    const result = await new TypeOrmTransactionRepository(
      managerWith(repo),
    ).update('tx-1', { status: 'APPROVED' });

    expect(repo.update).toHaveBeenCalledWith('tx-1', { status: 'APPROVED' });
    expect(result.isOk() && result.value.status).toBe('APPROVED');
  });

  it('returns TRANSACTION_NOT_FOUND when missing', async () => {
    const repo = repoMock();
    repo.findOneBy.mockResolvedValue(null);

    const result = await new TypeOrmTransactionRepository(
      managerWith(repo),
    ).findById('x');

    expect(result.isErr() && result.error.code).toBe('TRANSACTION_NOT_FOUND');
  });
});

describe('TypeOrmDeliveryRepository', () => {
  const row: DeliveryOrmEntity = {
    id: 'delivery-1',
    transactionId: 'tx-1',
    productId: 'product-1',
    customerId: 'customer-1',
    addressLine: 'Calle 1',
    city: 'Bogota',
    region: 'Cundinamarca',
    country: 'CO',
    postalCode: null,
    status: 'ASSIGNED',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it('creates a delivery', async () => {
    const repo = repoMock();
    repo.save.mockResolvedValue(row);
    const { id: _id, createdAt: _c, updatedAt: _u, ...newDelivery } = row;

    const result = await new TypeOrmDeliveryRepository(
      managerWith(repo),
    ).create(newDelivery);

    expect(result.isOk() && result.value.id).toBe('delivery-1');
  });

  it('finds by transaction id or returns null', async () => {
    const repo = repoMock();
    repo.findOneBy.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    const deliveries = new TypeOrmDeliveryRepository(managerWith(repo));

    const found = await deliveries.findByTransactionId('tx-1');
    const missing = await deliveries.findByTransactionId('tx-2');

    expect(found.isOk() && found.value?.status).toBe('ASSIGNED');
    expect(missing).toEqual(ok(null));
  });
});

describe('TypeOrmUnitOfWork', () => {
  const dataSourceRunning = () => {
    const manager = managerWith(repoMock());
    return {
      transaction: jest.fn((fn: (m: EntityManager) => Promise<unknown>) =>
        fn(manager),
      ),
    } as unknown as DataSource;
  };

  it('commits and returns the Ok result', async () => {
    const uow = new TypeOrmUnitOfWork(dataSourceRunning());

    const result = await uow.run((repos) => {
      expect(repos.products).toBeInstanceOf(TypeOrmProductRepository);
      expect(repos.transactions).toBeInstanceOf(TypeOrmTransactionRepository);
      expect(repos.deliveries).toBeInstanceOf(TypeOrmDeliveryRepository);
      return Promise.resolve(ok('done'));
    });

    expect(result).toEqual(ok('done'));
  });

  it('rolls back and returns the Err result', async () => {
    const uow = new TypeOrmUnitOfWork(dataSourceRunning());
    const failure = DomainErrors.insufficientStock(0, 1);

    const result = await uow.run(() => Promise.resolve(err(failure)));

    expect(result).toEqual(err(failure));
  });

  it('returns PERSISTENCE_ERROR when the database transaction itself fails', async () => {
    const dataSource = {
      transaction: jest.fn().mockRejectedValue(new Error('connection lost')),
    } as unknown as DataSource;

    const result = await new TypeOrmUnitOfWork(dataSource).run(() =>
      Promise.resolve(ok(1)),
    );

    expect(result.isErr() && result.error.code).toBe('PERSISTENCE_ERROR');
  });
});
