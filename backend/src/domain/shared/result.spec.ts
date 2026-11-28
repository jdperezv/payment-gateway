import { AsyncResult, Err, Ok, err, ok } from './result';

describe('Result', () => {
  describe('Ok', () => {
    const value = ok<number, string>(2);

    it('is ok and not err', () => {
      expect(value.isOk()).toBe(true);
      expect(value.isErr()).toBe(false);
      expect(value).toBeInstanceOf(Ok);
    });

    it('maps the value', () => {
      expect(value.map((n) => n * 3)).toEqual(ok(6));
    });

    it('ignores mapErr', () => {
      expect(value.mapErr((e) => `${e}!`)).toEqual(ok(2));
    });

    it('chains with andThen', () => {
      expect(value.andThen((n) => ok(n + 1))).toEqual(ok(3));
      expect(value.andThen(() => err('boom'))).toEqual(err('boom'));
    });

    it('matches the ok branch', () => {
      expect(
        value.match({ ok: (n) => `ok ${n}`, err: (e) => `err ${e}` }),
      ).toBe('ok 2');
    });
  });

  describe('Err', () => {
    const failure = err<string, number>('boom');

    it('is err and not ok', () => {
      expect(failure.isOk()).toBe(false);
      expect(failure.isErr()).toBe(true);
      expect(failure).toBeInstanceOf(Err);
    });

    it('skips map and andThen', () => {
      const fn = jest.fn();
      expect(failure.map(fn)).toEqual(err('boom'));
      expect(failure.andThen(fn)).toEqual(err('boom'));
      expect(fn).not.toHaveBeenCalled();
    });

    it('maps the error', () => {
      expect(failure.mapErr((e) => e.toUpperCase())).toEqual(err('BOOM'));
    });

    it('matches the err branch', () => {
      expect(
        failure.match({ ok: (n) => `ok ${n}`, err: (e) => `err ${e}` }),
      ).toBe('err boom');
    });
  });
});

describe('AsyncResult', () => {
  it('chains sync and async steps on the happy path', async () => {
    const result = await AsyncResult.ok<number, string>(1)
      .map((n) => n + 1)
      .map(async (n) => Promise.resolve(n * 10))
      .andThen((n) => ok<number, string>(n + 5))
      .andThen(async (n) => Promise.resolve(ok<number, string>(n * 2)))
      .toPromise();

    expect(result).toEqual(ok(50));
  });

  it('short-circuits after the first error', async () => {
    const later = jest.fn();
    const result = await AsyncResult.from(
      Promise.resolve(ok<number, string>(1)),
    )
      .andThen(() => err<string, number>('first'))
      .map(later)
      .andThen(later)
      .toPromise();

    expect(result).toEqual(err('first'));
    expect(later).not.toHaveBeenCalled();
  });

  it('tap keeps the original value when the effect succeeds', async () => {
    const effect = jest.fn(() => ok('ignored'));
    const result = await AsyncResult.ok<number, string>(7)
      .tap(effect)
      .toPromise();

    expect(result).toEqual(ok(7));
    expect(effect).toHaveBeenCalledWith(7);
  });

  it('tap propagates the effect error', async () => {
    const result = await AsyncResult.ok<number, string>(7)
      .tap(() => err('effect failed'))
      .toPromise();

    expect(result).toEqual(err('effect failed'));
  });

  it('orElse recovers from an error', async () => {
    const result = await AsyncResult.from(err<string, number>('boom'))
      .orElse((e) => ok<number, string>(e.length))
      .toPromise();

    expect(result).toEqual(ok(4));
  });

  it('orElse does nothing on the happy path', async () => {
    const recover = jest.fn();
    const result = await AsyncResult.ok<number, string>(3)
      .orElse(recover)
      .toPromise();

    expect(result).toEqual(ok(3));
    expect(recover).not.toHaveBeenCalled();
  });
});
