import { PASSWORD_LINK_TTL } from '@/utils/constants';

import { sendEmail } from '@/lib/resend';

import ResetPassword from '@/app/(auth)/_components/ResetPassword';
import Welcome from '@/app/(auth)/_components/Welcome';
import { isPasswordSet } from '@/db/account';
import { isCaptain } from '@/db/player';
import { updateUser } from '@/db/user';

vi.mock('better-auth/minimal', () => ({
  // Return the config so we can introspect and exercise its callbacks.
  betterAuth: vi.fn((config) => config),
}));

vi.mock('better-auth/adapters/drizzle', () => ({
  drizzleAdapter: vi.fn(() => ({ id: 'adapter' })),
}));

vi.mock('better-auth/api', () => ({
  // Return the handler itself so the test can call the hook directly.
  createAuthMiddleware: vi.fn((fn) => fn),
  APIError: class APIError extends Error {
    constructor(
      public status: string,
      public body: { code: string; message: string },
    ) {
      super(body.message);
    }
  },
}));

vi.mock('better-auth/next-js', () => ({
  nextCookies: vi.fn(() => ({ id: 'next-cookies' })),
}));

vi.mock('better-auth/plugins', () => ({
  // Expose the session callback so the test can call it directly.
  customSession: vi.fn((fn) => ({ id: 'custom-session', fn })),
}));

vi.mock('@better-auth/infra', () => ({
  dash: vi.fn(() => ({ id: 'dash' })),
  // Keep the options on the plugin: beforeEach clears the mock's calls.
  sentinel: vi.fn((options) => ({ id: 'sentinel', options })),
}));

vi.mock('@/drizzle', () => ({ default: { id: 'db' } }));

vi.mock('@/db/account', () => ({
  isPasswordSet: vi.fn(),
  updateLastSignIn: vi.fn(),
}));

vi.mock('@/db/player', () => ({ isCaptain: vi.fn() }));

vi.mock('@/db/user', () => ({ updateUser: vi.fn() }));

vi.mock('@/lib/resend', () => ({ sendEmail: vi.fn() }));

vi.mock('@/app/(auth)/_components/ResetPassword', () => ({
  default: vi.fn(() => '<p>reset</p>'),
}));

vi.mock('@/app/(auth)/_components/Welcome', () => ({
  default: vi.fn(() => '<p>welcome</p>'),
}));

vi.mock('@env', () => ({
  default: {
    DEV_URL: 'http://localhost:3000',
    PRODUCTION_URL: 'https://example.com',
  },
}));

/** The plugins depend on NODE_ENV, read when the module loads. */
async function load(nodeEnv: string) {
  vi.stubEnv('NODE_ENV', nodeEnv);
  vi.resetModules();
  const { default: auth } = await import('./auth');
  vi.unstubAllEnvs();
  return auth as unknown as AuthConfig;
}

// `betterAuth` is mocked to return the raw config; view it as such for assertions.
type SessionInput = { user: { id: string }; session: { id: string } };

type HookContext = {
  path: string;
  body?: { email?: string };
  context: { internalAdapter: { findUserByEmail: ReturnType<typeof vi.fn> } };
};

interface AuthConfig {
  trustedOrigins: Array<string>;
  user: { additionalFields: Record<string, unknown> };
  plugins: Array<{
    id: string;
    options?: unknown;
    hooks?: {
      before: Array<{
        matcher: (ctx: { path: string }) => boolean;
        handler: (ctx: HookContext) => Promise<void>;
      }>;
    };
    fn?: (input: SessionInput) => Promise<{
      user: { id: string; is_captain: boolean };
      session: { id: string };
    }>;
  }>;
  emailAndPassword: {
    enabled: boolean;
    disableSignUp: boolean;
    requireEmailVerification: boolean;
    resetPasswordTokenExpiresIn: number;
    sendResetPassword: (input: {
      user: { id: string; email: string };
      url: string;
    }) => Promise<void>;
    onPasswordReset: (input: { user: { id: string } }) => Promise<void>;
  };
}

const config = await load('production');

describe('auth config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('trusts the dev and production origins', () => {
    expect(config.trustedOrigins).toEqual([
      'http://localhost:3000',
      'https://example.com',
    ]);
  });

  test('enables email/password without verification', () => {
    expect(config.emailAndPassword.enabled).toBe(true);
    expect(config.emailAndPassword.requireEmailVerification).toBe(false);
    // Invite links are reset links; the /accounts guide quotes this TTL
    expect(config.emailAndPassword.resetPasswordTokenExpiresIn).toBe(
      PASSWORD_LINK_TTL,
    );
  });

  test('closes public self-registration', () => {
    // Members are created from /accounts through the internal adapter
    expect(config.emailAndPassword.disableSignUp).toBe(true);
  });

  test.each(['role', 'state', 'team_id'])(
    'never accepts %s from client input',
    (field) => {
      // Blocks mass-assignment through /sign-up/email and /update-user
      expect(config.user.additionalFields[field]).toMatchObject({
        input: false,
      });
    },
  );

  describe('sendResetPassword', () => {
    const URL = 'https://saigon-rovers.com/reset?token=abc';

    const send = () =>
      config.emailAndPassword.sendResetPassword({
        user: { id: 'user-1', email: 'jane.doe@example.com' },
        url: URL,
      });

    test('sends the reset email to a member with a password', async () => {
      vi.mocked(isPasswordSet).mockResolvedValue(true);

      await send();

      expect(isPasswordSet).toHaveBeenCalledWith('user-1');
      expect(ResetPassword).toHaveBeenCalledWith({
        name: 'jane.doe',
        url: URL,
      });
      expect(sendEmail).toHaveBeenCalledExactlyOnceWith({
        to: 'jane.doe@example.com',
        subject: 'Reset your password',
        html: '<p>reset</p>',
      });
    });

    test('welcomes a member without a password', async () => {
      vi.mocked(isPasswordSet).mockResolvedValue(false);

      await send();

      expect(Welcome).toHaveBeenCalledWith({ name: 'jane.doe', url: URL });
      expect(sendEmail).toHaveBeenCalledExactlyOnceWith({
        to: 'jane.doe@example.com',
        subject: 'Welcome to Saigon Rovers',
        html: '<p>welcome</p>',
      });
    });
  });

  describe('onPasswordReset', () => {
    test('marks the email as verified', async () => {
      await config.emailAndPassword.onPasswordReset({ user: { id: 'user-1' } });

      expect(updateUser).toHaveBeenCalledWith('user-1', {
        emailVerified: true,
      });
    });

    test('keeps the new password when marking fails', async () => {
      const error = new Error('db down');
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(updateUser).mockRejectedValueOnce(error);

      await expect(
        config.emailAndPassword.onPasswordReset({ user: { id: 'user-1' } }),
      ).resolves.toBeUndefined();

      expect(log).toHaveBeenCalledWith(expect.any(String), error);
      log.mockRestore();
    });
  });

  describe('sentinel', () => {
    test('allows Vietnam only and keeps stored emails as typed', () => {
      const plugin = config.plugins.find(({ id }) => id === 'sentinel');

      expect(plugin?.options).toEqual({
        security: expect.objectContaining({
          geoBlocking: { allowList: ['VN'], action: 'block' },
          // Normalizing would miss j.doe@gmail.com stored with its dot
          emailNormalization: { enabled: false },
        }),
      });
    });

    test('is left out of development, like its client plugin', async () => {
      const { plugins } = await load('development');

      expect(plugins.map(({ id }) => id)).toEqual([
        'dash',
        'reset-known-email',
        'custom-session',
        'next-cookies',
      ]);
    });

    test('is left out of e2e runs, together with the dashboard', async () => {
      vi.stubEnv('NEXT_PUBLIC_AUTH_INFRA', 'off');
      const { plugins } = await load('production');

      expect(plugins.map(({ id }) => id)).toEqual([
        'reset-known-email',
        'custom-session',
        'next-cookies',
      ]);
    });
  });

  describe('password reset for unknown emails', () => {
    const findUserByEmail = vi.fn();
    const hook = () =>
      config.plugins.find(({ id }) => id === 'reset-known-email')!.hooks!
        .before[0]!;
    const ctx = (body?: { email?: string }): HookContext => ({
      path: '/request-password-reset',
      body,
      context: { internalAdapter: { findUserByEmail } },
    });

    test('runs after Sentinel, so its velocity checks see every probe', () => {
      const ids = config.plugins.map(({ id }) => id);

      expect(ids.indexOf('reset-known-email')).toBeGreaterThan(
        ids.indexOf('sentinel'),
      );
    });

    test('matches the reset route only', () => {
      expect(hook().matcher({ path: '/request-password-reset' })).toBe(true);
      expect(hook().matcher({ path: '/sign-in/email' })).toBe(false);
    });

    test('lets a known email through, looked up in lowercase', async () => {
      findUserByEmail.mockResolvedValue({ user: { id: 'user-1' } });

      await expect(
        hook().handler(ctx({ email: ' Jane@Example.com ' })),
      ).resolves.toBeUndefined();
      expect(findUserByEmail).toHaveBeenCalledWith('jane@example.com');
    });

    test('rejects an email with no account', async () => {
      findUserByEmail.mockResolvedValue(null);

      await expect(
        hook().handler(ctx({ email: 'nobody@example.com' })),
      ).rejects.toMatchObject({
        status: 'NOT_FOUND',
        body: { code: 'USER_NOT_FOUND' },
      });
    });

    test('rejects a missing email without a lookup', async () => {
      await expect(hook().handler(ctx())).rejects.toMatchObject({
        body: { code: 'USER_NOT_FOUND' },
      });
      expect(findUserByEmail).not.toHaveBeenCalled();
    });
  });

  describe('custom session', () => {
    const plugin = () =>
      config.plugins.find(({ id }) => id === 'custom-session')!;

    test('does not declare is_captain as a user column', () => {
      expect(config.user.additionalFields).not.toHaveProperty('is_captain');
    });

    test('keeps nextCookies as the last plugin', () => {
      expect(config.plugins.at(-1)?.id).toBe('next-cookies');
    });

    test.each([true, false])(
      'reads is_captain from the player row (%s)',
      async (captain) => {
        vi.mocked(isCaptain).mockResolvedValue(captain);
        const input = { user: { id: 'user-1' }, session: { id: 's-1' } };

        const result = await plugin().fn!(input);

        expect(isCaptain).toHaveBeenCalledWith('user-1');
        expect(result).toEqual({
          user: { id: 'user-1', is_captain: captain },
          session: { id: 's-1' },
        });
      },
    );
  });
});
