import { HttpException, HttpStatus } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  aProduct,
  aTransaction,
  checkoutConfig,
} from '../../../../__tests__/fixtures';
import { CreateTransactionUseCase } from '../../../../application/use-cases/create-transaction.use-case';
import { GetCheckoutFeesUseCase } from '../../../../application/use-cases/get-checkout-fees.use-case';
import { GetProductByIdUseCase } from '../../../../application/use-cases/get-product-by-id.use-case';
import { GetProductsUseCase } from '../../../../application/use-cases/get-products.use-case';
import { GetTransactionUseCase } from '../../../../application/use-cases/get-transaction.use-case';
import { ProcessPaymentUseCase } from '../../../../application/use-cases/process-payment.use-case';
import { DomainErrors } from '../../../../domain/errors/domain-error';
import { err, ok } from '../../../../domain/shared/result';
import { CheckoutController } from './controllers/checkout.controller';
import { HealthController } from './controllers/health.controller';
import { ProductsController } from './controllers/products.controller';
import { TransactionsController } from './controllers/transactions.controller';
import { toHttpException, unwrapOrThrow } from './domain-error.mapper';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ProcessPaymentDto } from './dto/process-payment.dto';
import { TransactionResponseDto } from './dto/responses.dto';
import { isNotExpired, passesLuhn } from './validators/card.validators';

const errorsOf = <T extends object>(cls: new () => T, plain: object) =>
  validateSync(plainToInstance(cls, plain), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

const flatten = (errors: ReturnType<typeof validateSync>): string[] =>
  errors.flatMap((e) => [
    ...Object.values(e.constraints ?? {}),
    ...flatten(e.children ?? []),
  ]);

describe('card validators', () => {
  it.each([
    ['4242424242424242', true],
    ['5555555555554444', true],
    ['4242424242424241', false],
    ['42a2', false],
    ['', false],
  ])('passesLuhn(%s) = %s', (number, expected) => {
    expect(passesLuhn(number)).toBe(expected);
  });

  it('accepts a card valid until the end of its expiry month', () => {
    const now = new Date(Date.UTC(2028, 7, 31, 23, 0));
    expect(isNotExpired('08', '28', now)).toBe(true);
    expect(isNotExpired('07', '28', now)).toBe(false);
  });

  it('rejects impossible months', () => {
    expect(isNotExpired('13', '30')).toBe(false);
    expect(isNotExpired('00', '30')).toBe(false);
  });

  it('uses the current date by default', () => {
    expect(isNotExpired('12', '99')).toBe(true);
  });
});

describe('DTO validation', () => {
  const validTransaction = {
    productId: '11111111-1111-4111-8111-111111111111',
    quantity: 1,
    customer: {
      fullName: ' Ana Gómez ',
      email: 'ana@example.com',
      phone: '+573001234567',
    },
    shippingAddress: {
      addressLine: 'Calle 123 # 45-67',
      city: 'Bogotá',
      region: 'Cundinamarca',
      country: 'CO',
      postalCode: '110111',
    },
  };

  it('accepts a valid transaction request and trims strings', () => {
    expect(errorsOf(CreateTransactionDto, validTransaction)).toHaveLength(0);
    expect(
      plainToInstance(CreateTransactionDto, validTransaction).customer.fullName,
    ).toBe('Ana Gómez');
  });

  it('rejects invalid nested fields and unknown properties', () => {
    const messages = flatten(
      errorsOf(CreateTransactionDto, {
        ...validTransaction,
        productId: 'not-a-uuid',
        quantity: 10,
        price: 1,
        customer: { fullName: '1', email: 'nope', phone: 'abc' },
        shippingAddress: {
          ...validTransaction.shippingAddress,
          country: 'US',
          postalCode: '12',
        },
      }),
    );
    expect(messages.join(' | ')).toMatch(/productId must be a UUID/);
    expect(messages.join(' | ')).toMatch(/quantity must not be greater than 5/);
    expect(messages.join(' | ')).toMatch(/property price should not exist/);
    expect(messages.join(' | ')).toMatch(/email must be an email/);
    expect(messages.join(' | ')).toMatch(/phone must have 7 to 15 digits/);
    expect(messages.join(' | ')).toMatch(/country must be one of/);
    expect(messages.join(' | ')).toMatch(/postalCode must have 6 digits/);
  });

  const validPayment = {
    installments: 1,
    card: {
      number: '4242 4242 4242 4242',
      cvc: '123',
      expMonth: '08',
      expYear: '99',
      cardHolder: ' ANA GOMEZ ',
    },
  };

  it('accepts a valid payment and strips spaces from the card number', () => {
    expect(errorsOf(ProcessPaymentDto, validPayment)).toHaveLength(0);
    expect(plainToInstance(ProcessPaymentDto, validPayment).card.number).toBe(
      '4242424242424242',
    );
  });

  it('rejects an invalid card', () => {
    const messages = flatten(
      errorsOf(ProcessPaymentDto, {
        installments: 0,
        card: {
          number: '4242424242424241',
          cvc: '1',
          expMonth: '13',
          expYear: '20',
          cardHolder: '1',
        },
      }),
    ).join(' | ');
    expect(messages).toMatch(/card number is invalid/);
    expect(messages).toMatch(/cvc must have 3 or 4 digits/);
    expect(messages).toMatch(/expMonth must be MM/);
    expect(messages).toMatch(/card is expired/);
    expect(messages).toMatch(/cardHolder may only contain letters/);
    expect(messages).toMatch(/installments must not be less than 1/);
  });

  it('rejects non-string card values', () => {
    const messages = flatten(
      errorsOf(ProcessPaymentDto, {
        installments: 1,
        card: {
          number: 4242,
          cvc: '123',
          expMonth: 8,
          expYear: 28,
          cardHolder: 7,
        },
      }),
    ).join(' | ');
    expect(messages).toMatch(/card number is invalid/);
    expect(messages).toMatch(/card is expired/);
  });
});

describe('domain error mapper', () => {
  it.each([
    [DomainErrors.productNotFound('p'), HttpStatus.NOT_FOUND],
    [DomainErrors.transactionNotFound('t'), HttpStatus.NOT_FOUND],
    [DomainErrors.insufficientStock(0, 1), HttpStatus.CONFLICT],
    [DomainErrors.invalidTransactionState('x'), HttpStatus.CONFLICT],
    [DomainErrors.invalidInput('x'), HttpStatus.BAD_REQUEST],
    [DomainErrors.cardRejected('x'), HttpStatus.UNPROCESSABLE_ENTITY],
    [DomainErrors.paymentGateway('x'), HttpStatus.BAD_GATEWAY],
  ])('maps %o to HTTP %i', (error, status) => {
    const exception = toHttpException(error);
    expect(exception.getStatus()).toBe(status);
    expect(exception.getResponse()).toEqual({
      statusCode: status,
      error: error.code,
      message: error.message,
    });
  });

  it('hides internal error details', () => {
    const exception = toHttpException(
      DomainErrors.persistence('SELECT failed on host db-1'),
    );
    expect(exception.getStatus()).toBe(500);
    expect(exception.getResponse()).toMatchObject({
      message: 'Internal server error',
    });
  });

  it('unwrapOrThrow presents Ok values and throws on Err', () => {
    expect(unwrapOrThrow(ok(2), (n) => n * 2)).toBe(4);
    expect(() =>
      unwrapOrThrow(err(DomainErrors.invalidInput('bad')), (n) => n),
    ).toThrow(HttpException);
  });
});

describe('controllers', () => {
  it('ProductsController lists and finds products', async () => {
    const getProducts = {
      execute: jest.fn().mockResolvedValue(ok([aProduct()])),
    };
    const getProductById = {
      execute: jest
        .fn()
        .mockResolvedValueOnce(ok(aProduct()))
        .mockResolvedValueOnce(err(DomainErrors.productNotFound('x'))),
    };
    const controller = new ProductsController(
      getProducts as unknown as GetProductsUseCase,
      getProductById as unknown as GetProductByIdUseCase,
    );

    await expect(controller.findAll()).resolves.toEqual([aProduct()]);
    await expect(controller.findOne('product-1')).resolves.toEqual(aProduct());
    await expect(controller.findOne('x')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('TransactionsController creates, pays and reads transactions', async () => {
    const created = aTransaction();
    const approved = aTransaction({
      status: 'APPROVED',
      cardBrand: 'VISA',
      cardLastFour: '4242',
    });
    const createTransaction = {
      execute: jest.fn().mockResolvedValue(ok(created)),
    };
    const processPayment = {
      execute: jest.fn().mockResolvedValue(ok(approved)),
    };
    const getTransaction = {
      execute: jest
        .fn()
        .mockResolvedValueOnce(ok(approved))
        .mockResolvedValueOnce(err(DomainErrors.transactionNotFound('x'))),
    };
    const controller = new TransactionsController(
      createTransaction as unknown as CreateTransactionUseCase,
      processPayment as unknown as ProcessPaymentUseCase,
      getTransaction as unknown as GetTransactionUseCase,
    );
    const body = plainToInstance(ProcessPaymentDto, {
      installments: 1,
      card: {
        number: '4242424242424242',
        cvc: '123',
        expMonth: '08',
        expYear: '99',
        cardHolder: 'ANA',
      },
    });

    await expect(
      controller.create({} as CreateTransactionDto),
    ).resolves.toEqual(TransactionResponseDto.from(created));
    await expect(controller.pay('tx-1', body)).resolves.toMatchObject({
      status: 'APPROVED',
    });
    expect(processPayment.execute).toHaveBeenCalledWith({
      transactionId: 'tx-1',
      card: body.card,
      installments: 1,
    });
    await expect(controller.findOne('tx-1')).resolves.toMatchObject({
      status: 'APPROVED',
    });
    await expect(controller.findOne('x')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('TransactionResponseDto never exposes the gateway id or customer id', () => {
    const dto = TransactionResponseDto.from(
      aTransaction({ gatewayTransactionId: 'gw-secret' }),
    );
    expect(dto).not.toHaveProperty('gatewayTransactionId');
    expect(dto).not.toHaveProperty('customerId');
  });

  it('CheckoutController returns the fees', () => {
    const controller = new CheckoutController(
      new GetCheckoutFeesUseCase(checkoutConfig),
    );
    expect(controller.fees()).toEqual(checkoutConfig.fees);
  });

  it('HealthController answers ok', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok' });
  });
});
