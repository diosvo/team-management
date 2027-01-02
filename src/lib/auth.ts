import { dash, sentinel } from '@better-auth/infra';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { betterAuth, type BetterAuthOptions } from 'better-auth/minimal';
import { nextCookies } from 'better-auth/next-js';
import { customSession } from 'better-auth/plugins';
import type { BetterAuthPlugin } from 'better-auth/types';

import env from '@env';
import { COOKIE, PASSWORD_LINK_TTL } from '@/utils/constants';
import { isDeliverable } from '@/utils/email';
import { UserRole, UserState } from '@/utils/enum';

import { AUTH_RATE_LIMIT, authRateLimitStorage } from '@/lib/rate-limit';
import { sendEmail } from '@/lib/resend';

import ResetPassword from '@/app/(auth)/_components/ResetPassword';
import Welcome from '@/app/(auth)/_components/Welcome';
import { isPasswordSet, updateLastSignIn } from '@/db/account';
import { isCaptain } from '@/db/player';
import { updateUser } from '@/db/user';
import db from '@/drizzle';
import {
  AccountTable,
  SessionTable,
  UserTable,
  VerificationTable,
} from '@/drizzle/schema/user';

import { lockoutAfterHook, lockoutBeforeHook } from './login-lockout';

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
  // Keyed by client IP + path (Caddy sets X-Forwarded-For); `auth.api.*` calls skip it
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

      // No password yet: an invite, not a reset
      const message = (await isPasswordSet(user.id))
        ? { subject: 'Reset your password', html: ResetPassword({ name, url }) }
        : { subject: 'Welcome to Saigon Rovers', html: Welcome({ name, url }) };

      await sendEmail({ to: email, ...message });
    },
    // The link only reaches their inbox, so using it verifies the email
    onPasswordReset: async ({ user }) => {
      try {
        await updateUser(user.id, { emailVerified: true });
      } catch (error) {
        // The new password is already saved
        console.error('[auth] could not mark the email as verified', error);
      }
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
    // Trusted: Caddy overwrites X-Forwarded-For
    ipAddress: {
      ipAddressHeaders: ['x-forwarded-for'],
    },
    // One query for session + user (needs the Drizzle relations in schema/user)
    database: {
      joins: true,
    },
  },
  // Lock an account after repeated wrong passwords.
  hooks: {
    before: lockoutBeforeHook,
    after: lockoutAfterHook,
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

/** Says an email is unknown on reset; runs after sentinel() so it can't probe emails. */
const resetKnownEmail = {
  id: 'reset-known-email',
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.path === '/request-password-reset',
        handler: createAuthMiddleware(async (ctx) => {
          const email = String(ctx.body?.email ?? '')
            .trim()
            .toLowerCase();
          const found =
            email && (await ctx.context.internalAdapter.findUserByEmail(email));
          if (!found) {
            throw new APIError('NOT_FOUND', {
              code: 'USER_NOT_FOUND',
              message: 'User not found',
            });
          }
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;

/**
 * Better Auth dashboard (BETTER_AUTH_API_KEY).
 * - Left out of e2e runs (NEXT_PUBLIC_AUTH_INFRA=off), like Sentinel.
 */
const infraEnabled = process.env.NEXT_PUBLIC_AUTH_INFRA !== 'off';
const dashPlugins = (infraEnabled ? [dash()] : []) as [];

/**
 * Abuse checks on auth routes (BETTER_AUTH_API_KEY), production only.
 * - Pairs with sentinelClient (lib/auth-client).
 * - Empty-tuple type keeps the plugins' inferred types.
 * https://better-auth.com/docs/infrastructure/plugins/sentinel
 */
const sentinelPlugins = (
  process.env.NODE_ENV === 'production' && infraEnabled
    ? [
        sentinel({
          security: {
            geoBlocking: { allowList: ['VN'], action: 'block' },
            credentialStuffing: {
              enabled: true,
              thresholds: { challenge: 3, block: 5 },
              windowSeconds: 3600,
              cooldownSeconds: 900,
            },
            velocity: {
              enabled: true,
              maxSignInsPerIp: 50,
              maxPasswordResetsPerIp: 10,
              windowSeconds: 3600,
              action: 'challenge',
            },
            botBlocking: { action: 'challenge' },
            suspiciousIpBlocking: { action: 'block' },
            impossibleTravel: { enabled: true, action: 'challenge' },
            compromisedPassword: { enabled: true, action: 'block' },
            // On by default: j.doe@gmail.com → jdoe@gmail.com misses stored emails
            emailNormalization: { enabled: false },
          },
        }),
      ]
    : []
) as [];

export default betterAuth({
  ...options,
  plugins: [
    ...dashPlugins,
    ...sentinelPlugins,
    resetKnownEmail,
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
