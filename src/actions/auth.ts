/**
 * @description Typical steps for implementing a server action
 * 1. Create a server action function,
 * 2. Validate input data,
 * 3. Check user authentication,
 * 4. Perform database operation,
 * 5. Return success/error state within a message
 */

import { cache } from 'react';
import { headers } from 'next/headers';
import { forbidden, redirect, RedirectType } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import type { UserRole } from '@/utils/enum';
import {
  type Action,
  defineAbility,
  type Permission,
  type Resource,
} from '@/utils/permissions';
import { ResponseFactory } from '@/utils/response';

import auth from '@/lib/auth';
import {
  ACTION_RATE_LIMIT,
  type ActionRateLimit,
  consume,
} from '@/lib/rate-limit';

import type { User } from '@/drizzle/schema/user';
import { LOGIN_PATH } from '@/routes';

type ServerAction<T extends Array<unknown>, R> = (...args: T) => Promise<R>;

/**
 * Request-scoped session lookup. Reads the session table, not the signed
 * cookie cache, so a revoked session (Accounts → Sign out everywhere) stops
 * working on its next request instead of when the cache expires.
 */
export const verifySession = cache(async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });

  if (!session || !session.user) return null;

  return session;
});

/** Which budget an action spends: `false` for reads that never write. */
type RateLimitOption = ActionRateLimit | false;

/**
 * Spends one request of the user's budget. Returns the error response when
 * it's used up; a mutating action returns `Response`, so callers can pass it on.
 */
async function overLimit(
  user: User,
  scope: string,
  limit: RateLimitOption | undefined,
) {
  if (!limit) return null;

  const { allowed, retryAfter } = consume(
    `user:${user.id}|${limit.scope ?? scope}`,
    limit,
  );
  if (allowed) return null;

  // Relative: the server's clock zone isn't the member's.
  const minutes = Math.ceil(retryAfter / 60);
  const t = await getTranslations('actions.common');

  return ResponseFactory.error(t('rateLimited', { minutes }));
}

/**
 * Pass `limit` to rate-limit the action per user (see `ACTION_RATE_LIMIT`).
 * Without it, nothing is limited: plain `withAuth` actions only read.
 */
export function withAuth<T extends Array<unknown>, R>(
  serverAction: (user: User, ...args: T) => Promise<R>,
  limit?: ActionRateLimit,
): ServerAction<T, R> {
  return async (...args: T): Promise<R> => {
    const session = await verifySession();

    if (!session) {
      redirect(LOGIN_PATH, RedirectType.replace);
    }

    const user = session.user as User;
    const limited = await overLimit(user, 'auth', limit);
    if (limited) return limited as R;

    return serverAction(user, ...args);
  };
}

/**
 * Usage:
 * ```ts
 * 'use server';
 * const roster = withResource('roster');
 *
 * export const upsertPlayer = roster(['create', 'edit'], async (user, data) => {
 *   // action logic - `user` is guaranteed authenticated & authorized
 * });
 *
 * // single action shorthand
 * export const listPlayers = roster('view', async (user) => { ... });
 *
 * // a stricter budget, or `false` for a read gated by `create` / `edit`
 * export const uploadAvatar = profile(['edit'], upload, ACTION_RATE_LIMIT.upload);
 * ```
 *
 * Any action needing `create`, `edit` or `delete` is rate-limited per user
 * with `ACTION_RATE_LIMIT.mutation`, one budget per resource.
 */
export function withResource(resource: Resource) {
  return <T extends Array<unknown>, R>(
    actions: Action | Array<Action>,
    serverAction: (user: User, ...args: T) => Promise<R>,
    limit?: RateLimitOption,
  ): ServerAction<T, R> => {
    const list = Array.isArray(actions) ? actions : [actions];
    const required = list.map(
      (action) => `${resource}:${action}` as Permission,
    );
    const writes = list.some((action) => action !== 'view');
    const budget = limit ?? (writes && ACTION_RATE_LIMIT.mutation);

    return withAuth(async (user, ...args: T) => {
      const ability = defineAbility(
        user.role as UserRole,
        user.is_captain ?? false,
      );

      if (!ability.canAll(required)) forbidden();

      const limited = await overLimit(user, resource, budget);
      if (limited) return limited as R;

      return serverAction(user, ...args);
    });
  };
}
