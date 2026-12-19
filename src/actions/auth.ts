/**
 * Server action steps:
 * 1. Validate input
 * 2. Check authentication
 * 3. Run the database operation
 * 4. Return a success or error message
 */

import { randomUUID } from 'node:crypto';
import { cache } from 'react';
import { headers } from 'next/headers';
import { forbidden, redirect, RedirectType } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import {
  type Action,
  AuditStatus,
  AuditVerb,
  type Resource,
  type UserRole,
} from '@/utils/enum';
import { defineAbility, type Permission } from '@/utils/permissions';
import { ResponseFactory } from '@/utils/response';

import { auditContext, recordAudit } from '@/lib/audit';
import auth from '@/lib/auth';
import {
  ACTION_RATE_LIMIT,
  type ActionRateLimit,
  consume,
} from '@/lib/rate-limit';

import type { User } from '@/drizzle/schema/user';
import { LOGIN_PATH } from '@/routes';
import type { AuditEntry } from '@/types/audit';

type ServerAction<T extends Array<unknown>, R> = (...args: T) => Promise<R>;

/**
 * Request-scoped session lookup:
 * - Reads the session table, not the cookie cache
 * - Revoked sessions stop working on the next request
 */
export const verifySession = cache(async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });

  if (!session || !session.user) return null;

  return session;
});

/** Whether `error` is the interrupt `forbidden()` throws */
const isForbidden = (error: unknown) =>
  (error as Nullish<{ digest?: unknown }>)?.digest ===
  'NEXT_HTTP_ERROR_FALLBACK;403';

/** Which budget an action spends: `false` for reads that never write. */
type RateLimitOption = ActionRateLimit | false;

/** Returns an error response when the user's rate limit is exceeded. */
async function overLimit(
  user: User,
  limit: RateLimitOption | undefined,
  attempt: AuditEntry, // Recorded when over the limit; its resource is the budget
) {
  if (!limit) return null;

  const { allowed, retryAfter } = consume(
    `user:${user.id}|${limit.scope ?? attempt.resource}`,
    limit,
  );
  if (allowed) return null;

  await recordAudit(user, { ...attempt, status: AuditStatus.RATE_LIMITED });

  // Relative: the server's clock zone isn't the member's.
  const minutes = Math.ceil(retryAfter / 60);
  const t = await getTranslations('actions.common');

  return ResponseFactory.error(t('rateLimited', { minutes }));
}

/**
 * - Pass `limit` to enable per-user rate limiting.
 * - Plain `withAuth` actions are not limited.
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
    const context = {
      request_id: randomUUID(),
      session_id: session.session.id,
      // First hop is the client
      ip: (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim(),
    };

    return auditContext.run(context, async () => {
      const limited = await overLimit(user, limit, {
        resource: 'auth',
        action: AuditVerb.LIMITED,
      });
      if (limited) return limited as R;

      return serverAction(user, ...args);
    });
  };
}

/**
 * Usage:
 * ```ts
 * 'use server';
 * const roster = withResource(Resource.ROSTER);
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
 * Write actions share one `ACTION_RATE_LIMIT.mutation` budget per resource.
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

      const attempt: AuditEntry = { resource, action: list };
      const recordDenied = async () => {
        if (writes) {
          await recordAudit(user, {
            ...attempt,
            status: AuditStatus.FORBIDDEN,
          });
        }
      };

      if (!ability.canAll(required)) {
        await recordDenied();
        forbidden();
      }

      const limited = await overLimit(user, budget, attempt);
      if (limited) return limited as R;

      try {
        return await serverAction(user, ...args);
      } catch (error) {
        // The action's own checks, e.g. ownership
        if (isForbidden(error)) await recordDenied();
        throw error;
      }
    });
  };
}
