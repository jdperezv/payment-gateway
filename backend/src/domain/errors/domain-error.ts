export type DomainErrorCode =
  | 'PRODUCT_NOT_FOUND'
  | 'TRANSACTION_NOT_FOUND'
  | 'INSUFFICIENT_STOCK'
  | 'INVALID_TRANSACTION_STATE'
  | 'INVALID_INPUT'
  | 'CARD_REJECTED'
  | 'PAYMENT_GATEWAY_ERROR'
  | 'PERSISTENCE_ERROR';

export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: string;
}

const domainError = (code: DomainErrorCode, message: string): DomainError => ({
  code,
  message,
});

export const DomainErrors = {
  productNotFound: (id: string) =>
    domainError('PRODUCT_NOT_FOUND', `Product ${id} was not found`),
  transactionNotFound: (id: string) =>
    domainError('TRANSACTION_NOT_FOUND', `Transaction ${id} was not found`),
  insufficientStock: (available: number, requested: number) =>
    domainError(
      'INSUFFICIENT_STOCK',
      `Not enough stock: requested ${requested}, available ${available}`,
    ),
  invalidTransactionState: (message: string) =>
    domainError('INVALID_TRANSACTION_STATE', message),
  invalidInput: (message: string) => domainError('INVALID_INPUT', message),
  cardRejected: (message: string) => domainError('CARD_REJECTED', message),
  paymentGateway: (message: string) =>
    domainError('PAYMENT_GATEWAY_ERROR', message),
  persistence: (message: string) => domainError('PERSISTENCE_ERROR', message),
};
