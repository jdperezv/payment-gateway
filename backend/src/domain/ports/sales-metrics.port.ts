import { TransactionStatus } from '../entities/transaction';

/** Una transacción que llegó a su estado final (venta aprobada, rechazada o fallida). */
export interface SaleSettledEvent {
  readonly reference: string;
  readonly status: Exclude<TransactionStatus, 'PENDING'>;
  readonly productId: string;
  readonly productName: string;
  readonly quantity: number;
  readonly totalInCents: number;
  readonly currency: string;
  readonly cardBrand: string | null;
}

/**
 * Registra el resultado de cada venta para poder monitorearlas.
 * Nunca debe interrumpir el flujo de pago: si falla, solo se pierde la métrica.
 */
export abstract class SalesMetricsPort {
  abstract recordSettlement(event: SaleSettledEvent): void;
}
