import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api';

import env from '@env';

import { sendEmail } from '@/lib/resend';

import AccountLocked from '@/app/(auth)/_components/AccountLocked';
import {
  LOCK_MINUTES,
  selectLockedUntil,
  updateFailedLogin,
  updateLoginSucceeded,
} from '@/db/login-attempt';

/** The only route that checks a password against an email. */
export const SIGN_IN_PATH = '/sign-in/email';

/** Better Auth's code for a wrong email or password. */
const INVALID_CREDENTIALS = 'INVALID_EMAIL_OR_PASSWORD';

type HookContext = Partial<{ path: string; body: unknown }>;

/** The email of a password sign-in request, or `null` for other routes. */
function signInEmail({ path, body }: HookContext) {
  if (path !== SIGN_IN_PATH) return null;
  const email = (body as Nullish<{ email?: unknown }>)?.email;
  return typeof email === 'string' && email ? email : null;
}

/**
 * - Blocks sign-in for locked accounts.
 * - Returns 429 plus retry time for the login form.
 */
export async function assertNotLocked(email: string) {
  const lockedUntil = await selectLockedUntil(email);
  if (!lockedUntil) return;

  const seconds = Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - Date.now()) / 1000),
  );

  throw new APIError(
    'TOO_MANY_REQUESTS',
    {
      code: 'ACCOUNT_LOCKED',
      message: 'Too many failed sign-in attempts. Please try again later.',
    },
    { 'X-Retry-After': String(seconds) },
  );
}

/**
 * - Wrong passwords increment the count.
 * - Locking the account emails the owner.
 * - Successful sign-in clears the count.
 */
export async function trackSignInResult(email: string, returned: unknown) {
  if (isAPIError(returned)) {
    if (returned.body?.code !== INVALID_CREDENTIALS) return;

    const locked = await updateFailedLogin(email);
    if (locked) await notifyOwner(locked);
    return;
  }

  if (returned) await updateLoginSucceeded(email);
}

async function notifyOwner({ name, email }: { name: string; email: string }) {
  const origin =
    env.NODE_ENV === 'production' ? env.PRODUCTION_URL : env.DEV_URL;

  try {
    await sendEmail({
      to: email,
      subject: 'Your account is locked',
      html: AccountLocked({
        name,
        minutes: LOCK_MINUTES,
        url: new URL('/forgot-password', origin).toString(),
      }),
    });
  } catch (error) {
    // The lock stands even when the notice cannot be delivered.
    console.error('Failed to send the account-locked email', error);
  }
}

export const lockoutBeforeHook = createAuthMiddleware(async (ctx) => {
  const email = signInEmail(ctx);
  if (email) await assertNotLocked(email);
});

export const lockoutAfterHook = createAuthMiddleware(async (ctx) => {
  const email = signInEmail(ctx);
  if (email) await trackSignInResult(email, ctx.context.returned);
});
