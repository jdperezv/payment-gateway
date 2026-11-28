import { DomainError } from '../errors/domain-error';
import { Result } from '../shared/result';

/** Datos de tarjeta en tránsito: nunca se persisten ni se registran en logs. */
export interface CardData {
  readonly number: string;
  readonly cvc: string;
  readonly expMonth: string;
  readonly expYear: string;
  readonly cardHolder: string;
}

export interface CardToken {
  readonly token: string;
  readonly brand: string;
  readonly lastFour: string;
}

export type GatewayPaymentStatus =
  'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export interface GatewayPayment {
  readonly id: string;
  readonly status: GatewayPaymentStatus;
  readonly statusMessage: string | null;
}

export interface CreatePaymentRequest {
  readonly reference: string;
  readonly amountInCents: number;
  readonly currency: string;
  readonly customerEmail: string;
  readonly cardToken: string;
  readonly installments: number;
}

export abstract class PaymentGatewayPort {
  abstract tokenizeCard(
    card: CardData,
  ): Promise<Result<CardToken, DomainError>>;

  abstract createPayment(
    request: CreatePaymentRequest,
  ): Promise<Result<GatewayPayment, DomainError>>;

  abstract getPayment(id: string): Promise<Result<GatewayPayment, DomainError>>;
}
