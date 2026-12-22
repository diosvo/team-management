import { unstable_cache } from 'next/cache';

import type { CACHE_TAG } from '@/utils/constants';

/** Seconds before an edit made outside the app is picked up. */
const MAX_AGE = 5 * 60;

/** `T` after the cache stored it as JSON: every `Date` is a string. */
type Stored<T> = T extends Date
  ? string
  : T extends object
    ? { [Key in keyof T]: Stored<T[Key]> }
    : T;

/**
 * Keeps a rarely edited read in the Next.js data cache, for all requests.
 * - `revalidate.*` drops it on every write, so the next read is fresh.
 * - `load` must throw on failure: a returned fallback would be cached too.
 * - A `Date` comes back as a string; the caller turns it back.
 * @link https://nextjs.org/docs/app/guides/caching-without-cache-components
 */
export function cached<Args extends Array<string>, Result>(
  tag: (typeof CACHE_TAG)[keyof typeof CACHE_TAG],
  load: (...args: Args) => Promise<Result>,
) {
  return unstable_cache(load, [tag], {
    tags: [tag],
    revalidate: MAX_AGE,
  }) as unknown as (...args: Args) => Promise<Stored<Result>>;
}
