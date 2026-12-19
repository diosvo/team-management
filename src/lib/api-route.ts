/**
 * Entry point for every `src/app/api/` route handler.
 * - The proxy skips `/api`, so each handler must name its guard.
 * - `route-guard.test.ts` fails for a method not built here.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ApiGuard } from '@/utils/enum';
import { Status } from '@/utils/response';

import { isAuthorizedCron } from '@/lib/request';

import { verifySession } from '@/actions/auth';
import type { User } from '@/drizzle/schema/user';

/** Verifies a signed webhook against its raw body (read once, then passed on). */
export type VerifySignature = (req: NextRequest, body: string) => boolean;

/** Next's context for a route without dynamic segments. */
type StaticContext = { params: Promise<Record<string, never>> };

type RouteHandler<Granted, C> = (
  req: NextRequest,
  ctx: C & Granted,
) => Response | Promise<Response>;

type Route<C> = (req: NextRequest, ctx: C) => Promise<Response>;

type Grant = (
  req: NextRequest,
  verify?: VerifySignature,
) => Promise<Nullable<Record<string, unknown>>>;

/**
 * One check per guard; a new `ApiGuard` fails to compile without one.
 * - `SESSION`: a signed-in user; the handler receives `user`.
 * - `CRON`: the Bearer `CRON_SECRET` of a scheduled job.
 * - `SIGNED`: a signed webhook; the handler receives the verified `body`.
 * - `PUBLIC`: anyone, on purpose (static assets, the auth endpoints).
 */
const GRANTS: Record<ApiGuard, Grant> = {
  [ApiGuard.SESSION]: async () => {
    const session = await verifySession();
    return session ? { user: session.user as User } : null;
  },
  [ApiGuard.CRON]: async (req) => (isAuthorizedCron(req.headers) ? {} : null),
  [ApiGuard.SIGNED]: async (req, verify) => {
    if (!verify) return null;
    const body = await req.text();

    return verify(req, body) ? { body } : null;
  },
  [ApiGuard.PUBLIC]: async () => ({}),
};

const unauthorized = (guard: ApiGuard) =>
  NextResponse.json(
    {
      error: guard === ApiGuard.SIGNED ? 'Invalid signature' : 'Unauthorized',
    },
    { status: Status.UNAUTHORIZED },
  );

/**
 * Usage:
 * ```ts
 * export const GET = apiRoute(ApiGuard.SESSION, async (req, { user }) => { ... });
 *
 * export const GET = apiRoute<RouteContext<'/api/drive/[id]'>>(
 *   ApiGuard.SESSION,
 *   async (req, { user, params }) => { ... },
 * );
 *
 * export const POST = apiRoute(ApiGuard.SIGNED, isVerified, async (req, { body }) => { ... });
 * ```
 */
export function apiRoute<C extends object = StaticContext>(
  guard: typeof ApiGuard.SESSION,
  handler: RouteHandler<{ user: User }, C>,
): Route<C>;
export function apiRoute<C extends object = StaticContext>(
  guard: typeof ApiGuard.CRON | typeof ApiGuard.PUBLIC,
  handler: RouteHandler<unknown, C>,
): Route<C>;
export function apiRoute<C extends object = StaticContext>(
  guard: typeof ApiGuard.SIGNED,
  verify: VerifySignature,
  handler: RouteHandler<{ body: string }, C>,
): Route<C>;
export function apiRoute<C extends object>(
  guard: ApiGuard,
  // `never`: each overload above narrows what its handler receives.
  ...args: [RouteHandler<never, C>] | [VerifySignature, RouteHandler<never, C>]
): Route<C> {
  const [verify, handler] = args.length === 2 ? args : [undefined, args[0]];

  return async (req, ctx) => {
    const granted = await GRANTS[guard](req, verify);
    if (!granted) return unauthorized(guard);

    return handler(req, { ...ctx, ...granted } as never);
  };
}
