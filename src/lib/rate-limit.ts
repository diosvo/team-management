/**
 * Fixed-window rate limiter for Better Auth and server actions.
 * - In memory: one Node process; counts reset on restart.
 * - Move to Redis or Postgres for several instances.
 *
 * Keys:
 * - `<ip>|<path>`: Better Auth endpoints (public, keyed by client IP)
 * - `user:<id>|<scope>`: server actions (signed in, keyed by user id)
 */

export type RateLimitRule = {
  /** Window length in seconds. */
  window: number;
  /** Requests allowed per window. */
  max: number;
};

/** A rule for server actions; `scope` shares one budget across actions. */
export type ActionRateLimit = RateLimitRule & { scope?: string };

export type RateLimitResult =
  { allowed: true; retryAfter: null } | { allowed: false; retryAfter: number };

type Bucket = { count: number; resetAt: number };

/** Caps memory if someone floods the store with new keys (e.g. many IPs). */
export const MAX_ENTRIES = 10_000;

// On `globalThis`: one store across reloads and bundles
const STORE = Symbol.for('saigon-rovers.rate-limit');
const globalStore = globalThis as typeof globalThis & {
  [STORE]?: Map<string, Bucket>;
};
const store = (globalStore[STORE] ??= new Map<string, Bucket>());

function makeRoom(now: number) {
  for (const [key, bucket] of store) {
    if (bucket.resetAt <= now) store.delete(key);
  }
  // Still full: drop the oldest buckets (Map keeps insertion order).
  for (const key of store.keys()) {
    if (store.size < MAX_ENTRIES) break;
    store.delete(key);
  }
}

/** Counts one request against `key` and says whether it may go through. */
export function consume(
  key: string,
  { window, max }: RateLimitRule,
  now = Date.now(),
): RateLimitResult {
  const bucket = store.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && store.size >= MAX_ENTRIES) makeRoom(now);
    store.set(key, { count: 1, resetAt: now + window * 1000 });
    return { allowed: true, retryAfter: null };
  }

  if (bucket.count >= max) {
    return {
      allowed: false,
      retryAfter: Math.ceil((bucket.resetAt - now) / 1000),
    };
  }

  bucket.count++;
  return { allowed: true, retryAfter: null };
}

/** Test helper: clears every bucket. */
export function resetRateLimits() {
  store.clear();
}

/** The store size, for tests. */
export function rateLimitSize() {
  return store.size;
}

/** Better Auth `rateLimit.customStorage`: same store, keyed by IP + path. */
export const authRateLimitStorage = {
  consume: async (key: string, rule: RateLimitRule) => consume(key, rule),
};

/**
 * Better Auth endpoints (per IP + path).
 * https://better-auth.com/docs/concepts/rate-limit
 */
export const AUTH_RATE_LIMIT = {
  global: { window: 10, max: 100 }, // General endpoints; avoids `/get-session` 429s
  signIn: { window: 60, max: 5 }, // Password guesses
  emailLink: { window: 60 * 10, max: 3 }, // Email requests
  resetPassword: { window: 60, max: 5 }, // Password-reset token guesses
} satisfies Record<string, RateLimitRule>;

/** Server actions (per signed-in user). */
export const ACTION_RATE_LIMIT = {
  mutation: { window: 60, max: 30 }, // Create/edit/delete per resource
  upload: { scope: 'upload', window: 60 * 10, max: 10 }, // Image uploads
  email: { scope: 'email', window: 60 * 10, max: 5 }, // Password links and reports
  accountCreate: { scope: 'account-create', window: 60 * 10, max: 5 }, // Add-member submits (a batch counts once)
  feedback: { scope: 'feedback', window: 60 * 10, max: 5 }, // GitHub issues
} satisfies Record<string, ActionRateLimit>;
