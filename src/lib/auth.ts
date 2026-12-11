import { dash } from '@better-auth/infra';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth, type BetterAuthOptions } from 'better-auth/minimal';
import { nextCookies } from 'better-auth/next-js';
import { customSession } from 'better-auth/plugins';

import env from '@env';
import { COOKIE, PASSWORD_LINK_TTL } from '@/utils/constants';
import { isDeliverable } from '@/utils/email';
import { UserRole, UserState } from '@/utils/enum';

import { AUTH_RATE_LIMIT, authRateLimitStorage } from '@/lib/rate-limit';
import { sendEmail } from '@/lib/resend';

import ResetPassword from '@/app/(auth)/_components/ResetPassword';
import { updateLastSignIn } from '@/db/account';
import { isCaptain } from '@/db/player';
import db from '@/drizzle';
import {
  AccountTable,
  SessionTable,
  UserTable,
  VerificationTable,
} from '@/drizzle/schema/user';

const options = {
  appName: 'Saigon Rovers Basketball Club Portal',
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: UserTable,
      session: SessionTable,
      account: AccountTable,
      verification: VerificationTable,
    },
  }),
  trustedOrigins: [env.DEV_URL, env.PRODUCTION_URL],
  // https://better-auth.com/docs/concepts/rate-limit
  // Public endpoints, so keyed by client IP + path. Caddy replaces any
  // client-sent X-Forwarded-For with the real address, which Better Auth reads.
  // Calls made from server code (`auth.api.*`) skip these limits.
  rateLimit: {
    enabled: true,
    ...AUTH_RATE_LIMIT.global,
    customStorage: authRateLimitStorage,
    customRules: {
      '/get-session': false, // read on every navigation
      '/sign-in/*': AUTH_RATE_LIMIT.signIn, // authClient.signIn.email
      '/request-password-reset': AUTH_RATE_LIMIT.emailLink, // authClient.requestPasswordReset
      '/reset-password': AUTH_RATE_LIMIT.resetPassword, // authClient.resetPassword
      '/reset-password/*': AUTH_RATE_LIMIT.resetPassword, // the emailed link
    },
  },
  emailAndPassword: {
    enabled: true,
    // Members are only ever added from /accounts
    disableSignUp: true,
    requireEmailVerification: false,
    // Invites use the same link, so the guide on /accounts quotes this value
    resetPasswordTokenExpiresIn: PASSWORD_LINK_TTL,
    sendResetPassword: async ({ user, url }) => {
      const email = user.email;
      // A member added without an email: answer as usual, send nothing
      if (!isDeliverable(email)) return;
      const name = email.split('@')[0] ?? email;

      await sendEmail({
        to: email,
        subject: 'Create a new password',
        html: ResetPassword({ name, url }),
      });
    },
  },
  // `input: false`: clients can't set these fields through public endpoints; only server code can write them.
  user: {
    additionalFields: {
      state: {
        type: 'string', // userRoleEnum
        required: true,
        defaultValue: UserState.UNKNOWN,
        input: false,
      },
      role: {
        type: 'string', // userStateEnum
        required: true,
        defaultValue: UserRole.PLAYER,
        input: false,
      },
      team_id: {
        type: 'string',
        required: true,
        input: false,
      },
    },
  },
  advanced: {
    cookiePrefix: COOKIE.prefix,
    // Caddy (deploy/Caddyfile) overwrites any client-sent X-Forwarded-For with
    // the real client address, so this single-value header can be trusted.
    ipAddress: {
      ipAddressHeaders: ['x-forwarded-for'],
    },
    // One query for session + user (needs the Drizzle relations in schema/user)
    database: {
      joins: true,
    },
  },
  // A new session means a sign-in: keep when and from which IP for /accounts
  databaseHooks: {
    session: {
      create: {
        after: async ({ userId, createdAt, ipAddress }) => {
          try {
            await updateLastSignIn(userId, createdAt, ipAddress);
          } catch (error) {
            // Never block a sign-in over bookkeeping
            console.error('[auth] could not record the sign-in', error);
          }
        },
      },
    },
  },
  // https://better-auth.com/docs/concepts/session-management
  session: {
    expiresIn: COOKIE.expires,
    cookieCache: {
      enabled: true,
      maxAge: COOKIE.maxAge, // Cache duration in seconds
      strategy: COOKIE.strategy,
    },
  },
} satisfies BetterAuthOptions;

export default betterAuth({
  ...options,
  plugins: [
    dash(),
    // `is_captain` is joined here for permission checks.
    customSession(
      async ({ user, session }) => ({
        user: { ...user, is_captain: await isCaptain(user.id) },
        session,
      }),
      options,
    ),
    nextCookies(), // Ensure that it is the last plugin in the array
  ],
});
