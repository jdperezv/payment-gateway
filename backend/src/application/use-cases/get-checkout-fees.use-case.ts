import { Fees } from '../../domain/entities/transaction';
import { DomainError } from '../../domain/errors/domain-error';
import { Result, ok } from '../../domain/shared/result';
import { CheckoutConfig } from '../config/checkout-config';

/** Tarifas vigentes, para que el resumen muestre lo mismo que se cobrará. */
export class GetCheckoutFeesUseCase {
  constructor(private readonly config: CheckoutConfig) {}

  execute(): Result<Fees, DomainError> {
    return ok(this.config.fees);
  }
}
