/**
 * Railway Oriented Programming (ROP).
 *
 * Un `Result` representa una de dos vías: la vía feliz (`Ok`) o la vía de error (`Err`).
 * Las funciones se encadenan con `map` / `andThen`; en cuanto aparece un `Err`,
 * el resto del encadenamiento se salta y el error viaja hasta el final.
 */
export type Result<T, E> = Ok<T, E> | Err<T, E>;

interface ResultMatcher<T, E, R> {
  ok: (value: T) => R;
  err: (error: E) => R;
}

export class Ok<T, E> {
  readonly kind = 'ok' as const;

  constructor(readonly value: T) {}

  isOk(): this is Ok<T, E> {
    return true;
  }

  isErr(): this is Err<T, E> {
    return false;
  }

  map<U>(fn: (value: T) => U): Result<U, E> {
    return new Ok(fn(this.value));
  }

  mapErr<F>(_fn: (error: E) => F): Result<T, F> {
    return new Ok(this.value);
  }

  andThen<U, F>(fn: (value: T) => Result<U, F>): Result<U, E | F> {
    return fn(this.value);
  }

  match<R>(matcher: ResultMatcher<T, E, R>): R {
    return matcher.ok(this.value);
  }
}

export class Err<T, E> {
  readonly kind = 'err' as const;

  constructor(readonly error: E) {}

  isOk(): this is Ok<T, E> {
    return false;
  }

  isErr(): this is Err<T, E> {
    return true;
  }

  map<U>(_fn: (value: T) => U): Result<U, E> {
    return new Err(this.error);
  }

  mapErr<F>(fn: (error: E) => F): Result<T, F> {
    return new Err(fn(this.error));
  }

  andThen<U, F>(_fn: (value: T) => Result<U, F>): Result<U, E | F> {
    return new Err(this.error);
  }

  match<R>(matcher: ResultMatcher<T, E, R>): R {
    return matcher.err(this.error);
  }
}

export const ok = <T, E = never>(value: T): Result<T, E> => new Ok(value);
export const err = <E, T = never>(error: E): Result<T, E> => new Err(error);

type MaybePromise<T> = T | Promise<T>;

/**
 * Versión asíncrona del riel: permite encadenar pasos que devuelven
 * `Result` o `Promise<Result>` sin anidar `await` ni `if`.
 */
export class AsyncResult<T, E> {
  private constructor(private readonly promise: Promise<Result<T, E>>) {}

  static from<T, E>(input: MaybePromise<Result<T, E>>): AsyncResult<T, E> {
    return new AsyncResult(Promise.resolve(input));
  }

  static ok<T, E = never>(value: T): AsyncResult<T, E> {
    return new AsyncResult(Promise.resolve(ok<T, E>(value)));
  }

  map<U>(fn: (value: T) => MaybePromise<U>): AsyncResult<U, E> {
    return new AsyncResult(
      this.promise.then(async (result): Promise<Result<U, E>> =>
        result.isOk() ? ok(await fn(result.value)) : err(result.error),
      ),
    );
  }

  andThen<U, F>(
    fn: (value: T) => MaybePromise<Result<U, F>>,
  ): AsyncResult<U, E | F> {
    return new AsyncResult(
      this.promise.then((result): MaybePromise<Result<U, E | F>> =>
        result.isOk() ? fn(result.value) : err(result.error),
      ),
    );
  }

  /** Ejecuta un efecto que puede fallar, pero conserva el valor original. */
  tap<F>(
    fn: (value: T) => MaybePromise<Result<unknown, F>>,
  ): AsyncResult<T, E | F> {
    return this.andThen(async (value) => {
      const result = await fn(value);
      return result.isOk() ? ok<T, F>(value) : err<F, T>(result.error);
    });
  }

  /** Permite recuperarse de un error y volver a la vía feliz (o cambiar el error). */
  orElse<F>(fn: (error: E) => MaybePromise<Result<T, F>>): AsyncResult<T, F> {
    return new AsyncResult(
      this.promise.then((result): MaybePromise<Result<T, F>> =>
        result.isOk() ? ok(result.value) : fn(result.error),
      ),
    );
  }

  toPromise(): Promise<Result<T, E>> {
    return this.promise;
  }
}
