import { createHash } from 'node:crypto';

export interface IntegritySignatureInput {
  readonly reference: string;
  readonly amountInCents: number;
  readonly currency: string;
  readonly integritySecret: string;
}

/** Firma de integridad exigida por la pasarela: SHA256(reference + amountInCents + currency + secret). */
export const buildIntegritySignature = ({
  reference,
  amountInCents,
  currency,
  integritySecret,
}: IntegritySignatureInput): string =>
  createHash('sha256')
    .update(`${reference}${amountInCents}${currency}${integritySecret}`)
    .digest('hex');
