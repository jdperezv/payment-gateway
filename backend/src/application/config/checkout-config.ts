import { Fees } from '../../domain/entities/transaction';

export interface PaymentPollingConfig {
  /** Cuántas veces consultar la pasarela mientras el pago siga PENDING. */
  readonly maxAttempts: number;
  /** Espera entre consultas, en milisegundos. */
  readonly intervalMs: number;
}

export abstract class CheckoutConfig {
  abstract readonly fees: Fees;
  abstract readonly paymentPolling: PaymentPollingConfig;
}
