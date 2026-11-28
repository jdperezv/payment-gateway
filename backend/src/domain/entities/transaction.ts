import { DomainError, DomainErrors } from '../errors/domain-error';
import { Result, err, ok } from '../shared/result';

export type TransactionStatus =
  'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

export const FINAL_TRANSACTION_STATUSES: readonly TransactionStatus[] = [
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
];

export interface ShippingAddress {
  readonly addressLine: string;
  readonly city: string;
  readonly region: string;
  readonly country: string;
  readonly postalCode?: string;
}

export interface Transaction {
  readonly id: string;
  readonly reference: string;
  readonly productId: string;
  readonly customerId: string;
  readonly quantity: number;
  readonly productAmountInCents: number;
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly totalInCents: number;
  readonly currency: string;
  readonly status: TransactionStatus;
  readonly gatewayTransactionId: string | null;
  readonly cardBrand: string | null;
  readonly cardLastFour: string | null;
  readonly shippingAddress: ShippingAddress;
  readonly statusMessage: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type NewTransaction = Omit<
  Transaction,
  'id' | 'createdAt' | 'updatedAt'
>;

export interface Fees {
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
}

export interface PricingInput {
  readonly unitPriceInCents: number;
  readonly quantity: number;
  readonly fees: Fees;
}

export interface Pricing {
  readonly productAmountInCents: number;
  readonly baseFeeInCents: number;
  readonly deliveryFeeInCents: number;
  readonly totalInCents: number;
}

export const calculatePricing = ({
  unitPriceInCents,
  quantity,
  fees,
}: PricingInput): Pricing => {
  const productAmountInCents = unitPriceInCents * quantity;
  return {
    productAmountInCents,
    baseFeeInCents: fees.baseFeeInCents,
    deliveryFeeInCents: fees.deliveryFeeInCents,
    totalInCents:
      productAmountInCents + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
};

export const isFinalStatus = (status: TransactionStatus): boolean =>
  FINAL_TRANSACTION_STATUSES.includes(status);

/** Solo se puede pagar una transacción PENDING que aún no fue enviada a la pasarela. */
export const ensurePayable = (
  transaction: Transaction,
): Result<Transaction, DomainError> => {
  if (transaction.status !== 'PENDING') {
    return err(
      DomainErrors.invalidTransactionState(
        `Transaction is already ${transaction.status}`,
      ),
    );
  }
  if (transaction.gatewayTransactionId) {
    return err(
      DomainErrors.invalidTransactionState(
        'Transaction payment is already being processed',
      ),
    );
  }
  return ok(transaction);
};
