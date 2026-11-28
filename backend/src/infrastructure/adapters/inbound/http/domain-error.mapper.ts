import { HttpException, HttpStatus } from '@nestjs/common';
import {
  DomainError,
  DomainErrorCode,
} from '../../../../domain/errors/domain-error';
import { Result } from '../../../../domain/shared/result';

const STATUS_BY_CODE: Record<DomainErrorCode, HttpStatus> = {
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  TRANSACTION_NOT_FOUND: HttpStatus.NOT_FOUND,
  INSUFFICIENT_STOCK: HttpStatus.CONFLICT,
  INVALID_TRANSACTION_STATE: HttpStatus.CONFLICT,
  INVALID_INPUT: HttpStatus.BAD_REQUEST,
  CARD_REJECTED: HttpStatus.UNPROCESSABLE_ENTITY,
  PAYMENT_GATEWAY_ERROR: HttpStatus.BAD_GATEWAY,
  PERSISTENCE_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
};

export const toHttpException = (error: DomainError): HttpException => {
  const statusCode = STATUS_BY_CODE[error.code];
  // Los errores internos no exponen detalles al cliente.
  const message =
    statusCode === HttpStatus.INTERNAL_SERVER_ERROR
      ? 'Internal server error'
      : error.message;
  return new HttpException(
    { statusCode, error: error.code, message },
    statusCode,
  );
};

/** Final del riel en la capa HTTP: devuelve el valor o lanza la excepción HTTP equivalente. */
export const unwrapOrThrow = <T, R>(
  result: Result<T, DomainError>,
  present: (value: T) => R,
): R =>
  result.match({
    ok: present,
    err: (error) => {
      throw toHttpException(error);
    },
  });
