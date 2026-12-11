import { createHash, timingSafeEqual } from 'node:crypto';

import env from '@env';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Authorize a cron request via its Bearer CRON_SECRET. Compares digests in
 * constant time, so response timing doesn't leak the secret.
 */
export function isAuthorizedCron(headers: Headers): boolean {
  if (!env.CRON_SECRET) return false;
  return timingSafeEqual(
    digest(headers.get('authorization') ?? ''),
    digest(`Bearer ${env.CRON_SECRET}`),
  );
}

/**
 * Host + origin of the incoming request, honoring the proxy's
 * `x-forwarded-proto`. Null when the host header is missing.
 */
export function requestOrigin(
  headers: Headers,
): Nullable<{ host: string; origin: string }> {
  const host = headers.get('host');
  if (!host) return null;

  const proto = headers.get('x-forwarded-proto') ?? 'http';
  return { host, origin: headers.get('origin') ?? `${proto}://${host}` };
}
