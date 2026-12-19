import { createHash, timingSafeEqual } from 'node:crypto';

import env from '@env';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Checks a cron request's Bearer CRON_SECRET in constant time. */
export function isAuthorizedCron(headers: Headers): boolean {
  if (!env.CRON_SECRET) return false;
  return timingSafeEqual(
    digest(headers.get('authorization') ?? ''),
    digest(`Bearer ${env.CRON_SECRET}`),
  );
}

/** Request host + origin, honoring `x-forwarded-proto`; null without a host. */
export function requestOrigin(
  headers: Headers,
): Nullable<{ host: string; origin: string }> {
  const host = headers.get('host');
  if (!host) return null;

  const proto = headers.get('x-forwarded-proto') ?? 'http';
  return { host, origin: headers.get('origin') ?? `${proto}://${host}` };
}
