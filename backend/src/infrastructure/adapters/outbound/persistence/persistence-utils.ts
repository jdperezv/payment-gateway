import { Logger } from '@nestjs/common';
import {
  DomainError,
  DomainErrors,
} from '../../../../domain/errors/domain-error';
import { Result, err, ok } from '../../../../domain/shared/result';

const logger = new Logger('Persistence');

/**
 * Convierte una operación de base de datos que puede lanzar excepciones
 * en un `Result`, para que nunca se escape un throw hacia los casos de uso.
 */
export const attempt = async <T>(
  operation: () => Promise<T>,
): Promise<Result<T, DomainError>> => {
  try {
    return ok(await operation());
  } catch (error) {
    logger.error(
      'Database operation failed',
      error instanceof Error ? error.stack : String(error),
    );
    return err(DomainErrors.persistence('Database operation failed'));
  }
};

/** Igual que `attempt`, pero devuelve el error indicado si el resultado es null. */
export const attemptFound = async <T>(
  operation: () => Promise<T | null>,
  notFound: () => DomainError,
): Promise<Result<T, DomainError>> => {
  const result = await attempt(operation);
  return result.andThen((value) =>
    value === null
      ? err<DomainError, T>(notFound())
      : ok<T, DomainError>(value),
  );
};
