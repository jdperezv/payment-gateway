import { SaleSettledEvent } from '../../../../domain/ports/sales-metrics.port';
import {
  CloudWatchEmfSalesMetricsAdapter,
  SALES_METRICS_NAMESPACE,
} from './cloudwatch-emf-sales-metrics.adapter';

const sale = (overrides: Partial<SaleSettledEvent> = {}): SaleSettledEvent => ({
  reference: 'CHK-1',
  status: 'APPROVED',
  productId: 'product-1',
  productName: 'Parlante',
  quantity: 2,
  totalInCents: 34_280_000,
  currency: 'COP',
  cardBrand: 'VISA',
  ...overrides,
});

const capture = () => {
  const lines: string[] = [];
  const adapter = new CloudWatchEmfSalesMetricsAdapter(
    (line) => lines.push(line),
    () => 1_700_000_000_000,
  );
  const last = () => JSON.parse(lines.at(-1) ?? '{}') as Record<string, any>;
  return { adapter, lines, last };
};

describe('CloudWatchEmfSalesMetricsAdapter', () => {
  it('writes one EMF line with metrics for an approved sale', () => {
    const { adapter, lines, last } = capture();

    adapter.recordSettlement(sale());

    expect(lines).toHaveLength(1);
    const line = last();
    expect(line._aws).toEqual({
      Timestamp: 1_700_000_000_000,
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
    });
    expect(line).toMatchObject({
      Service: 'checkout-api',
      event: 'sale_settled',
      SalesApproved: 1,
      SalesDeclined: 0,
      SalesFailed: 0,
      UnitsSold: 2,
      RevenueCOP: 342_800,
      status: 'APPROVED',
      productName: 'Parlante',
      totalCOP: 342_800,
    });
  });

  it('counts a declined sale without revenue or units', () => {
    const { adapter, last } = capture();

    adapter.recordSettlement(sale({ status: 'DECLINED' }));

    expect(last()).toMatchObject({
      SalesApproved: 0,
      SalesDeclined: 1,
      SalesFailed: 0,
      UnitsSold: 0,
      RevenueCOP: 0,
      totalCOP: 342_800,
    });
  });

  it.each(['ERROR', 'VOIDED'] as const)(
    'counts %s as a failed sale',
    (status) => {
      const { adapter, last } = capture();

      adapter.recordSettlement(sale({ status }));

      expect(last()).toMatchObject({ SalesFailed: 1, SalesDeclined: 0 });
    },
  );

  it('never throws if writing the line fails', () => {
    const adapter = new CloudWatchEmfSalesMetricsAdapter(() => {
      throw new Error('stdout closed');
    });

    expect(() => adapter.recordSettlement(sale())).not.toThrow();
  });

  it('writes to stdout by default', () => {
    const write = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    try {
      new CloudWatchEmfSalesMetricsAdapter().recordSettlement(sale());
      expect(write).toHaveBeenCalledWith(
        expect.stringMatching(/"event":"sale_settled".*\n$/),
      );
    } finally {
      write.mockRestore();
    }
  });
});
