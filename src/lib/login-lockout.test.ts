import { APIError } from 'better-auth/api';
import { addMinutes } from 'date-fns';

import { sendEmail } from '@/lib/resend';

import AccountLocked from '@/app/(auth)/_components/AccountLocked';
import {
  selectLockedUntil,
  updateFailedLogin,
  updateLoginSucceeded,
} from '@/db/login-attempt';

import {
  assertNotLocked,
  lockoutAfterHook,
  lockoutBeforeHook,
  SIGN_IN_PATH,
  trackSignInResult,
} from './login-lockout';

vi.mock('better-auth/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('better-auth/api')>()),
  // Expose the raw handler so the hooks can be called directly.
  createAuthMiddleware: vi.fn((handler) => handler),
}));

vi.mock('@/db/login-attempt', () => ({
  LOCK_MINUTES: 15,
  selectLockedUntil: vi.fn(),
  updateFailedLogin: vi.fn(),
  updateLoginSucceeded: vi.fn(),
}));

vi.mock('@/lib/resend', () => ({ sendEmail: vi.fn() }));

vi.mock('@/app/(auth)/_components/AccountLocked', () => ({
  default: vi.fn(() => '<p>locked</p>'),
}));

const env = vi.hoisted(() => ({
  NODE_ENV: 'production',
  DEV_URL: 'http://localhost:3000',
  PRODUCTION_URL: 'https://portal.example.com',
}));

vi.mock('@env', () => ({ default: env }));

const EMAIL = 'player@example.com';

const invalidCredentials = () =>
  new APIError('UNAUTHORIZED', {
    code: 'INVALID_EMAIL_OR_PASSWORD',
    message: 'Invalid email or password',
  });

type Hook = (ctx: unknown) => Promise<void>;
const before = lockoutBeforeHook as unknown as Hook;
const after = lockoutAfterHook as unknown as Hook;

describe('assertNotLocked', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('lets an unlocked account through', async () => {
    vi.mocked(selectLockedUntil).mockResolvedValue(null);

    await expect(assertNotLocked(EMAIL)).resolves.toBeUndefined();
  });

  test('refuses a locked account with 429 and the seconds left', async () => {
    vi.mocked(selectLockedUntil).mockResolvedValue(addMinutes(new Date(), 10));

    const error = await assertNotLocked(EMAIL).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(APIError);
    const apiError = error as APIError;
    expect(apiError.statusCode).toBe(429);
    expect(apiError.body?.code).toBe('ACCOUNT_LOCKED');
    const seconds = Number(
      (apiError.headers as Record<string, string>)['X-Retry-After'],
    );
    expect(seconds).toBeGreaterThan(590);
    expect(seconds).toBeLessThanOrEqual(600);
  });
});

describe('trackSignInResult', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('counts a wrong password without notifying below the limit', async () => {
    vi.mocked(updateFailedLogin).mockResolvedValue(null);

    await trackSignInResult(EMAIL, invalidCredentials());

    expect(updateFailedLogin).toHaveBeenCalledWith(EMAIL);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  test('emails the owner when the attempt locks the account', async () => {
    vi.mocked(updateFailedLogin).mockResolvedValue({
      name: 'Player',
      email: EMAIL,
      failed_login_attempts: 0,
      locked_until: addMinutes(new Date(), 15),
    });

    await trackSignInResult(EMAIL, invalidCredentials());

    expect(AccountLocked).toHaveBeenCalledWith({
      name: 'Player',
      minutes: 15,
      url: 'https://portal.example.com/forgot-password',
    });
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: EMAIL }),
    );
  });

  test('links to the dev site outside production', async () => {
    env.NODE_ENV = 'development';
    vi.mocked(updateFailedLogin).mockResolvedValue({
      name: 'Player',
      email: EMAIL,
      failed_login_attempts: 0,
      locked_until: addMinutes(new Date(), 15),
    });

    await trackSignInResult(EMAIL, invalidCredentials());

    expect(AccountLocked).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'http://localhost:3000/forgot-password',
      }),
    );
    env.NODE_ENV = 'production';
  });

  test('keeps the lock when the notice cannot be sent', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(updateFailedLogin).mockResolvedValue({
      name: 'Player',
      email: EMAIL,
      failed_login_attempts: 0,
      locked_until: addMinutes(new Date(), 15),
    });
    vi.mocked(sendEmail).mockRejectedValue(new Error('resend down'));

    await expect(
      trackSignInResult(EMAIL, invalidCredentials()),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  test('ignores errors other than wrong credentials', async () => {
    await trackSignInResult(
      EMAIL,
      new APIError('TOO_MANY_REQUESTS', { code: 'ACCOUNT_LOCKED' }),
    );

    expect(updateFailedLogin).not.toHaveBeenCalled();
    expect(updateLoginSucceeded).not.toHaveBeenCalled();
  });

  test('clears the count after a successful sign-in', async () => {
    await trackSignInResult(EMAIL, { token: 't', user: { id: '1' } });

    expect(updateLoginSucceeded).toHaveBeenCalledWith(EMAIL);
  });

  test('does nothing when the sign-in returned nothing', async () => {
    await trackSignInResult(EMAIL, null);

    expect(updateFailedLogin).not.toHaveBeenCalled();
    expect(updateLoginSucceeded).not.toHaveBeenCalled();
  });
});

describe('hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('only watch the email sign-in route', async () => {
    await before({ path: '/sign-up/email', body: { email: EMAIL } });
    await after({
      path: '/get-session',
      body: { email: EMAIL },
      context: { returned: invalidCredentials() },
    });

    expect(selectLockedUntil).not.toHaveBeenCalled();
    expect(updateFailedLogin).not.toHaveBeenCalled();
  });

  test('check the lock before a sign-in', async () => {
    vi.mocked(selectLockedUntil).mockResolvedValue(null);

    await before({ path: SIGN_IN_PATH, body: { email: EMAIL } });

    expect(selectLockedUntil).toHaveBeenCalledWith(EMAIL);
  });

  test('track the result after a sign-in', async () => {
    vi.mocked(updateFailedLogin).mockResolvedValue(null);

    await after({
      path: SIGN_IN_PATH,
      body: { email: EMAIL },
      context: { returned: invalidCredentials() },
    });

    expect(updateFailedLogin).toHaveBeenCalledWith(EMAIL);
  });

  test('skip a request without an email', async () => {
    await before({ path: SIGN_IN_PATH, body: {} });

    expect(selectLockedUntil).not.toHaveBeenCalled();
  });
});
