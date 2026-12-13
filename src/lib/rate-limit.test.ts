import {
  authRateLimitStorage,
  consume,
  MAX_ENTRIES,
  rateLimitSize,
  resetRateLimits,
} from './rate-limit';

const RULE = { window: 60, max: 2 };
const NOW = Date.UTC(2026, 11, 11, 9);

describe('consume', () => {
  test('allows up to `max` requests in a window, then blocks', () => {
    expect(consume('k', RULE, NOW)).toEqual({
      allowed: true,
      retryAfter: null,
    });
    expect(consume('k', RULE, NOW + 1000)).toEqual({
      allowed: true,
      retryAfter: null,
    });
    expect(consume('k', RULE, NOW + 15_500)).toEqual({
      allowed: false,
      retryAfter: 45, // rounded up from 44.5s
    });
  });

  test('starts a new window once the old one ends', () => {
    consume('k', RULE, NOW);
    consume('k', RULE, NOW);

    expect(consume('k', RULE, NOW + 60_000).allowed).toBe(true);
  });

  test('counts each key on its own', () => {
    consume('a', { window: 60, max: 1 }, NOW);

    expect(consume('a', { window: 60, max: 1 }, NOW).allowed).toBe(false);
    expect(consume('b', { window: 60, max: 1 }, NOW).allowed).toBe(true);
  });

  test('uses the current time by default', () => {
    expect(consume('k', RULE).allowed).toBe(true);
  });

  describe('when the store is full', () => {
    const fill = (resetIn: (i: number) => number) => {
      for (let i = 0; i < MAX_ENTRIES; i++) {
        consume(`key-${i}`, { window: resetIn(i), max: 1 }, NOW);
      }
    };

    test('drops expired buckets first', () => {
      // Odd keys expire after 1s, even keys after an hour
      fill((i) => (i % 2 ? 1 : 3600));

      consume('new', RULE, NOW + 2000);

      expect(rateLimitSize()).toBe(MAX_ENTRIES / 2 + 1);
      expect(consume('key-0', { window: 3600, max: 1 }, NOW).allowed).toBe(
        false,
      );
    });

    test('drops the oldest buckets when none expired', () => {
      fill(() => 3600);

      consume('new', RULE, NOW);

      expect(rateLimitSize()).toBe(MAX_ENTRIES);
      // key-0 was evicted, so it starts over
      expect(consume('key-0', { window: 3600, max: 1 }, NOW).allowed).toBe(
        true,
      );
    });

    test('keeps counting an existing key without evicting', () => {
      fill(() => 3600);

      consume('key-5', { window: 3600, max: 1 }, NOW);

      expect(rateLimitSize()).toBe(MAX_ENTRIES);
    });
  });
});

describe('resetRateLimits', () => {
  test('clears every bucket', () => {
    consume('k', RULE, NOW);
    resetRateLimits();

    expect(rateLimitSize()).toBe(0);
  });
});

describe('authRateLimitStorage', () => {
  test('shares the store with server actions', async () => {
    await expect(
      authRateLimitStorage.consume('1.2.3.4|/sign-in/email', {
        window: 60,
        max: 1,
      }),
    ).resolves.toEqual({ allowed: true, retryAfter: null });
    expect(rateLimitSize()).toBe(1);
  });
});
