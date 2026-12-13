/**
 * Fixed-window rate limiter shared by Better Auth (`rateLimit.customStorage`)
 * and server actions (`withAuth` / `withResource`).
 *
 * The app runs as one Node process (the `app` container behind Caddy), so an
 * in-memory store is shared by every request. Counts reset on restart, which is
 * fine for abuse throttling. Move this to Redis or Postgres if the app ever
 * runs more than one instance.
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

// On `globalThis` so dev reloads and separately bundled route/action modules
// share one store.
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
  /** Every other endpoint; loose so `/get-session` polling never 429s. */
  global: { window: 10, max: 100 },
  /** Password guesses. */
  signIn: { window: 60, max: 5 },
  /** Each request sends an email. */
  emailLink: { window: 60 * 10, max: 3 },
  /** Token guesses on the "Create a new password" page. */
  resetPassword: { window: 60, max: 5 },
} satisfies Record<string, RateLimitRule>;

/** Server actions (per signed-in user). */
export const ACTION_RATE_LIMIT = {
  /** Default for any create / edit / delete, one budget per resource. */
  mutation: { window: 60, max: 30 },
  /** Image uploads (avatar, team logo). */
  upload: { scope: 'upload', window: 60 * 10, max: 10 },
  /** Actions that send email: password links, "Run now" reports. */
  email: { scope: 'email', window: 60 * 10, max: 5 },
  /** Feedback opens a GitHub issue. */
  feedback: { scope: 'feedback', window: 60 * 10, max: 5 },
} satisfies Record<string, ActionRateLimit>;
