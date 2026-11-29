import {
  SaleSettledEvent,
  SalesMetricsPort,
} from '../../../../domain/ports/sales-metrics.port';

export const SALES_METRICS_NAMESPACE = 'CheckoutFlow/Sales';
export const SALES_METRICS_SERVICE = 'checkout-api';
export const SALE_SETTLED_EVENT = 'sale_settled';

export type LineWriter = (line: string) => void;

const stdoutWriter: LineWriter = (line) => {
  process.stdout.write(`${line}\n`);
};

/**
 * Publica cada venta como una línea JSON en formato CloudWatch Embedded Metric Format (EMF).
 * En Lambda, CloudWatch convierte esa línea en métricas (sin llamadas extra a la API)
 * y la misma línea queda consultable en Logs Insights (ventas por producto, últimas ventas...).
 */
export class CloudWatchEmfSalesMetricsAdapter extends SalesMetricsPort {
  constructor(
    private readonly write: LineWriter = stdoutWriter,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  recordSettlement(event: SaleSettledEvent): void {
    const approved = event.status === 'APPROVED';
    const line = {
      _aws: {
        Timestamp: this.now(),
        CloudWatchMetrics: [
          {
            Namespace: SALES_METRICS_NAMESPACE,
            Dimensions: [['Service']],
            Metrics: [
              { Name: 'SalesApproved', Unit: 'Count' },
              { Name: 'SalesDeclined', Unit: 'Count' },
              { Name: 'SalesFailed', Unit: 'Count' },
              { Name: 'UnitsSold', Unit: 'Count' },
              { Name: 'RevenueCOP', Unit: 'None' },
            ],
          },
        ],
      },
      Service: SALES_METRICS_SERVICE,
      event: SALE_SETTLED_EVENT,
      SalesApproved: approved ? 1 : 0,
      SalesDeclined: event.status === 'DECLINED' ? 1 : 0,
      SalesFailed:
        event.status === 'ERROR' || event.status === 'VOIDED' ? 1 : 0,
      UnitsSold: approved ? event.quantity : 0,
      RevenueCOP: approved ? event.totalInCents / 100 : 0,
      status: event.status,
      reference: event.reference,
      productId: event.productId,
      productName: event.productName,
      quantity: event.quantity,
      totalCOP: event.totalInCents / 100,
      currency: event.currency,
      cardBrand: event.cardBrand,
    };

    try {
      this.write(JSON.stringify(line));
    } catch {
      // Una métrica perdida nunca debe romper un pago.
    }
  }
}
