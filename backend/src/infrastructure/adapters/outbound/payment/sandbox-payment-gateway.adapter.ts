import { Logger } from '@nestjs/common';
import {
  DomainError,
  DomainErrors,
} from '../../../../domain/errors/domain-error';
import {
  CardData,
  CardToken,
  CreatePaymentRequest,
  GatewayPayment,
  GatewayPaymentStatus,
  PaymentGatewayPort,
} from '../../../../domain/ports/payment-gateway.port';
import { AsyncResult, Result, err, ok } from '../../../../domain/shared/result';
import { buildIntegritySignature } from './integrity-signature';

export interface SandboxGatewayConfig {
  readonly baseUrl: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly integritySecret: string;
  readonly timeoutMs: number;
}

export type FetchFn = typeof fetch;

interface TokenResponse {
  data: { id: string; brand: string; last_four: string };
}

interface MerchantResponse {
  data: {
    presigned_acceptance: { acceptance_token: string };
    presigned_personal_data_auth: { acceptance_token: string };
  };
}

interface TransactionResponse {
  data: { id: string; status: string; status_message?: string | null };
}

interface AcceptanceTokens {
  readonly acceptance: string;
  readonly personalDataAuth: string;
}

const KNOWN_STATUSES: readonly GatewayPaymentStatus[] = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
];

const toGatewayStatus = (status: string): GatewayPaymentStatus =>
  (KNOWN_STATUSES as readonly string[]).includes(status)
    ? (status as GatewayPaymentStatus)
    : 'ERROR';

const toGatewayPayment = ({ data }: TransactionResponse): GatewayPayment => ({
  id: data.id,
  status: toGatewayStatus(data.status),
  statusMessage: data.status_message ?? null,
});

type HttpFailure =
  { kind: 'http'; status: number; body: unknown } | { kind: 'network' };

/**
 * Adaptador de salida hacia la pasarela de pagos (ambiente Sandbox).
 * Nunca registra en logs datos de tarjeta ni llaves.
 */
export class SandboxPaymentGatewayAdapter extends PaymentGatewayPort {
  private readonly logger = new Logger(SandboxPaymentGatewayAdapter.name);

  constructor(
    private readonly config: SandboxGatewayConfig,
    private readonly fetchFn: FetchFn = fetch,
  ) {
    super();
  }

  tokenizeCard(card: CardData): Promise<Result<CardToken, DomainError>> {
    return AsyncResult.from(
      this.request<TokenResponse>('/tokens/cards', {
        method: 'POST',
        auth: this.config.publicKey,
        body: {
          number: card.number,
          cvc: card.cvc,
          exp_month: card.expMonth,
          exp_year: card.expYear,
          card_holder: card.cardHolder,
        },
      }),
    )
      .map(({ data }) => ({
        token: data.id,
        brand: data.brand,
        lastFour: data.last_four,
      }))
      .orElse((failure) =>
        err<DomainError, CardToken>(
          failure.kind === 'http' && failure.status === 422
            ? DomainErrors.cardRejected(
                'The card data was rejected by the payment provider',
              )
            : this.toGatewayError('tokenize card', failure),
        ),
      )
      .toPromise();
  }

  createPayment(
    request: CreatePaymentRequest,
  ): Promise<Result<GatewayPayment, DomainError>> {
    return AsyncResult.from(this.getAcceptanceTokens())
      .andThen((tokens) =>
        AsyncResult.from(
          this.request<TransactionResponse>('/transactions', {
            method: 'POST',
            auth: this.config.privateKey,
            body: {
              acceptance_token: tokens.acceptance,
              accept_personal_auth: tokens.personalDataAuth,
              amount_in_cents: request.amountInCents,
              currency: request.currency,
              signature: buildIntegritySignature({
                reference: request.reference,
                amountInCents: request.amountInCents,
                currency: request.currency,
                integritySecret: this.config.integritySecret,
              }),
              customer_email: request.customerEmail,
              reference: request.reference,
              payment_method: {
                type: 'CARD',
                token: request.cardToken,
                installments: request.installments,
              },
            },
          }),
        )
          .map(toGatewayPayment)
          .orElse((failure) =>
            err<DomainError, GatewayPayment>(
              this.toGatewayError('create transaction', failure),
            ),
          )
          .toPromise(),
      )
      .toPromise();
  }

  getPayment(id: string): Promise<Result<GatewayPayment, DomainError>> {
    return AsyncResult.from(
      this.request<TransactionResponse>(
        `/transactions/${encodeURIComponent(id)}`,
        { method: 'GET' },
      ),
    )
      .map(toGatewayPayment)
      .orElse((failure) =>
        err<DomainError, GatewayPayment>(
          this.toGatewayError('get transaction', failure),
        ),
      )
      .toPromise();
  }

  /** Los tokens de aceptación de términos se obtienen del comercio en cada pago. */
  private getAcceptanceTokens(): Promise<
    Result<AcceptanceTokens, DomainError>
  > {
    return AsyncResult.from(
      this.request<MerchantResponse>(
        `/merchants/${encodeURIComponent(this.config.publicKey)}`,
        { method: 'GET' },
      ),
    )
      .map(({ data }) => ({
        acceptance: data.presigned_acceptance.acceptance_token,
        personalDataAuth: data.presigned_personal_data_auth.acceptance_token,
      }))
      .orElse((failure) =>
        err<DomainError, AcceptanceTokens>(
          this.toGatewayError('get acceptance tokens', failure),
        ),
      )
      .toPromise();
  }

  private async request<T>(
    path: string,
    options: { method: 'GET' | 'POST'; auth?: string; body?: unknown },
  ): Promise<Result<T, HttpFailure>> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.auth) {
      headers.Authorization = `Bearer ${options.auth}`;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const response = await this.fetchFn(`${this.config.baseUrl}${path}`, {
        method: options.method,
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      const body: unknown = await response.json().catch(() => null);
      return response.ok
        ? ok(body as T)
        : err({ kind: 'http', status: response.status, body });
    } catch {
      return err({ kind: 'network' });
    }
  }

  private toGatewayError(operation: string, failure: HttpFailure): DomainError {
    // Solo se registra el código HTTP: el cuerpo podría contener datos sensibles.
    const detail =
      failure.kind === 'http' ? `HTTP ${failure.status}` : 'network error';
    this.logger.warn(`Payment provider failed to ${operation}: ${detail}`);
    return DomainErrors.paymentGateway(
      `Payment provider failed to ${operation}`,
    );
  }
}
