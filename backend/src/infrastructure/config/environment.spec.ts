import 'reflect-metadata';
import { validateEnvironment } from './environment';

const validEnv = {
  DB_HOST: 'localhost',
  DB_USER: 'checkout',
  DB_PASSWORD: 'checkout',
  DB_NAME: 'checkout',
  PAYMENT_GATEWAY_URL: 'https://sandbox.test/v1',
  PAYMENT_GATEWAY_PUBLIC_KEY: 'pub',
  PAYMENT_GATEWAY_PRIVATE_KEY: 'prv',
  PAYMENT_GATEWAY_INTEGRITY_SECRET: 'integrity',
  BASE_FEE_IN_CENTS: '300000',
  DELIVERY_FEE_IN_CENTS: '1000000',
};

describe('validateEnvironment', () => {
  it('parses numbers and applies defaults', () => {
    const env = validateEnvironment(validEnv);
    expect(env.BASE_FEE_IN_CENTS).toBe(300000);
    expect(env.PORT).toBe(3000);
    expect(env.DB_PORT).toBe(5432);
    expect(env.DB_SSL).toBe('false');
    expect(env.PAYMENT_POLL_ATTEMPTS).toBe(10);
  });

  it('fails fast when a required variable is missing or invalid', () => {
    const { PAYMENT_GATEWAY_PRIVATE_KEY: _omit, ...missing } = validEnv;
    expect(() => validateEnvironment(missing)).toThrow(
      /Invalid environment configuration/,
    );
    expect(() =>
      validateEnvironment({ ...validEnv, BASE_FEE_IN_CENTS: '-1' }),
    ).toThrow(/BASE_FEE_IN_CENTS must not be less than 0/);
  });
});
