import { createHash } from 'node:crypto';
import { buildIntegritySignature } from './integrity-signature';
import {
  FetchFn,
  SandboxGatewayConfig,
  SandboxPaymentGatewayAdapter,
} from './sandbox-payment-gateway.adapter';

const config: SandboxGatewayConfig = {
  baseUrl: 'https://sandbox.test/v1',
  publicKey: 'pub_test_key',
  privateKey: 'prv_test_key',
  integritySecret: 'integrity_secret',
  timeoutMs: 5_000,
};

const jsonResponse = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  }) as Response;

const card = {
  number: '4242424242424242',
  cvc: '123',
  expMonth: '08',
  expYear: '28',
  cardHolder: 'ANA GOMEZ',
};

const merchantBody = {
  data: {
    presigned_acceptance: { acceptance_token: 'acc_token' },
    presigned_personal_data_auth: { acceptance_token: 'personal_token' },
  },
};

describe('buildIntegritySignature', () => {
  it('hashes reference + amount + currency + secret with SHA-256', () => {
    const expected = createHash('sha256')
      .update('REF-11000COPsecret')
      .digest('hex');
    expect(
      buildIntegritySignature({
        reference: 'REF-1',
        amountInCents: 1000,
        currency: 'COP',
        integritySecret: 'secret',
      }),
    ).toBe(expected);
  });
});

describe('SandboxPaymentGatewayAdapter', () => {
  const setup = () => {
    const fetchFn = jest.fn() as jest.MockedFunction<FetchFn>;
    return {
      fetchFn,
      adapter: new SandboxPaymentGatewayAdapter(config, fetchFn),
    };
  };

  const requestBody = (fetchFn: jest.MockedFunction<FetchFn>, call: number) =>
    JSON.parse(fetchFn.mock.calls[call][1]?.body as string) as Record<
      string,
      unknown
    >;

  describe('tokenizeCard', () => {
    it('sends the card with the public key and maps the token', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue(
        jsonResponse(201, {
          data: { id: 'tok_1', brand: 'VISA', last_four: '4242' },
        }),
      );

      const result = await adapter.tokenizeCard(card);

      expect(result.isOk() && result.value).toEqual({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
      });
      const [url, init] = fetchFn.mock.calls[0];
      expect(url).toBe('https://sandbox.test/v1/tokens/cards');
      expect(init?.method).toBe('POST');
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        'Bearer pub_test_key',
      );
      expect(requestBody(fetchFn, 0)).toEqual({
        number: card.number,
        cvc: card.cvc,
        exp_month: '08',
        exp_year: '28',
        card_holder: 'ANA GOMEZ',
      });
    });

    it('maps a 422 to CARD_REJECTED', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue(
        jsonResponse(422, { error: { type: 'INPUT' } }),
      );

      const result = await adapter.tokenizeCard(card);

      expect(result.isErr() && result.error.code).toBe('CARD_REJECTED');
    });

    it('maps a 500 to PAYMENT_GATEWAY_ERROR', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue(jsonResponse(500, null));

      const result = await adapter.tokenizeCard(card);

      expect(result.isErr() && result.error.code).toBe('PAYMENT_GATEWAY_ERROR');
    });

    it('maps network failures to PAYMENT_GATEWAY_ERROR', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockRejectedValue(new Error('ECONNRESET'));

      const result = await adapter.tokenizeCard(card);

      expect(result.isErr() && result.error.code).toBe('PAYMENT_GATEWAY_ERROR');
    });

    it('handles responses without a JSON body', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue({
        ok: false,
        status: 503,
        json: () => Promise.reject(new SyntaxError('no json')),
      } as Response);

      const result = await adapter.tokenizeCard(card);

      expect(result.isErr() && result.error.code).toBe('PAYMENT_GATEWAY_ERROR');
    });
  });

  describe('createPayment', () => {
    const request = {
      reference: 'CHK-1',
      amountInCents: 17_290_000,
      currency: 'COP',
      customerEmail: 'ana@example.com',
      cardToken: 'tok_1',
      installments: 2,
    };

    it('gets acceptance tokens and creates a signed transaction', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn
        .mockResolvedValueOnce(jsonResponse(200, merchantBody))
        .mockResolvedValueOnce(
          jsonResponse(201, { data: { id: 'gw-1', status: 'PENDING' } }),
        );

      const result = await adapter.createPayment(request);

      expect(result.isOk() && result.value).toEqual({
        id: 'gw-1',
        status: 'PENDING',
        statusMessage: null,
      });
      expect(fetchFn.mock.calls[0][0]).toBe(
        'https://sandbox.test/v1/merchants/pub_test_key',
      );
      const [url, init] = fetchFn.mock.calls[1];
      expect(url).toBe('https://sandbox.test/v1/transactions');
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        'Bearer prv_test_key',
      );
      expect(requestBody(fetchFn, 1)).toEqual({
        acceptance_token: 'acc_token',
        accept_personal_auth: 'personal_token',
        amount_in_cents: 17_290_000,
        currency: 'COP',
        signature: buildIntegritySignature({
          reference: 'CHK-1',
          amountInCents: 17_290_000,
          currency: 'COP',
          integritySecret: 'integrity_secret',
        }),
        customer_email: 'ana@example.com',
        reference: 'CHK-1',
        payment_method: { type: 'CARD', token: 'tok_1', installments: 2 },
      });
    });

    it('fails when the acceptance tokens cannot be fetched', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValueOnce(jsonResponse(404, null));

      const result = await adapter.createPayment(request);

      expect(result.isErr() && result.error.message).toMatch(
        /acceptance tokens/,
      );
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('fails when the transaction is rejected by the provider', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn
        .mockResolvedValueOnce(jsonResponse(200, merchantBody))
        .mockResolvedValueOnce(jsonResponse(422, { error: {} }));

      const result = await adapter.createPayment(request);

      expect(result.isErr() && result.error.message).toMatch(
        /create transaction/,
      );
    });
  });

  describe('getPayment', () => {
    it('maps known statuses and status messages', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue(
        jsonResponse(200, {
          data: { id: 'gw-1', status: 'DECLINED', status_message: 'Rechazada' },
        }),
      );

      const result = await adapter.getPayment('gw-1');

      expect(result.isOk() && result.value).toEqual({
        id: 'gw-1',
        status: 'DECLINED',
        statusMessage: 'Rechazada',
      });
      expect(fetchFn.mock.calls[0][0]).toBe(
        'https://sandbox.test/v1/transactions/gw-1',
      );
      expect(fetchFn.mock.calls[0][1]?.body).toBeUndefined();
    });

    it('maps unknown statuses to ERROR', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue(
        jsonResponse(200, { data: { id: 'gw-1', status: 'SOMETHING_NEW' } }),
      );

      const result = await adapter.getPayment('gw-1');

      expect(result.isOk() && result.value.status).toBe('ERROR');
    });

    it('fails on HTTP errors', async () => {
      const { fetchFn, adapter } = setup();
      fetchFn.mockResolvedValue(jsonResponse(500, null));

      const result = await adapter.getPayment('gw-1');

      expect(result.isErr() && result.error.code).toBe('PAYMENT_GATEWAY_ERROR');
    });
  });

  it('uses the global fetch by default', () => {
    expect(new SandboxPaymentGatewayAdapter(config)).toBeInstanceOf(
      SandboxPaymentGatewayAdapter,
    );
  });
});
