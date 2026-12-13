import type { NextRequest, NextResponse } from 'next/server';
import { getCookieCache, getSessionCookie } from 'better-auth/cookies';

import env from '@env';
import { UserRole } from '@/utils/enum';

import { DEFAULT_LOGIN_REDIRECT, LOGIN_PATH } from '@/routes';
import { MOCK_USER } from '@/test/mocks/user';

import proxy from './proxy';

vi.mock('better-auth/cookies', () => ({
  getSessionCookie: vi.fn(),
  getCookieCache: vi.fn(),
}));

const mockGetSessionCookie = vi.mocked(getSessionCookie);
const mockGetCookieCache = vi.mocked(getCookieCache);

const ORIGIN = env.DEV_URL;

function buildRequest(
  pathname: string,
  { nextAction = false, cookies = [] as Array<{ name: string }> } = {},
) {
  const headers = new Headers();
  if (nextAction) headers.set('next-action', '1');

  return {
    headers,
    nextUrl: new URL(`${ORIGIN}${pathname}`),
    cookies: { getAll: () => cookies },
  } as unknown as NextRequest;
}

/** Absolute `Location` header → pathname, or `null` when the request passed through. */
function redirectPath(response: NextResponse) {
  const location = response.headers.get('location');
  return location ? new URL(location).pathname : null;
}

/** Internal rewrite target → pathname, or `null` when nothing was rewritten. */
function rewritePath(response: NextResponse) {
  const target = response.headers.get('x-middleware-rewrite');
  return target ? new URL(target).pathname : null;
}

/** Simulate a present (`token`) or absent (`null`) `sgr.session_token` cookie. */
function withSessionToken(present: boolean) {
  mockGetSessionCookie.mockReturnValue(present ? 'signed-token' : null);
}

/** Simulate the signed `sgr.session_data` cache resolving to a session, or failing. */
function withSessionCache(role: Nullable<UserRole>) {
  mockGetCookieCache.mockResolvedValue(
    role
      ? {
          session: {
            id: 'test-session-id',
            createdAt: new Date(),
            updatedAt: new Date(),
            expiresAt: new Date(),
            token: 'test-token',
            userId: 'test-user-id',
          },
          user: { ...MOCK_USER, role },
          updatedAt: Date.now(),
        }
      : null,
  );
}

describe('proxy middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    withSessionToken(false);
  });

  test('skips auth entirely for server actions (next-action header)', async () => {
    const response = await proxy(
      buildRequest(DEFAULT_LOGIN_REDIRECT, { nextAction: true }),
    );

    expect(redirectPath(response)).toBeNull();
    // Returns before reading any cookie.
    expect(mockGetSessionCookie).not.toHaveBeenCalled();
    expect(mockGetCookieCache).not.toHaveBeenCalled();
  });

  describe('public docs (language rewrite, no auth)', () => {
    test('rewrites the unprefixed docs root to the default language', async () => {
      const response = await proxy(buildRequest('/docs'));

      expect(rewritePath(response)).toBe('/docs/en');
      expect(redirectPath(response)).toBeNull();
      expect(mockGetSessionCookie).not.toHaveBeenCalled();
    });

    test('rewrites an unprefixed docs page to the default language', async () => {
      const response = await proxy(
        buildRequest('/docs/features/team-management/roster'),
      );

      expect(rewritePath(response)).toBe(
        '/docs/en/features/team-management/roster',
      );
    });

    test('serves a prefixed non-default language as-is', async () => {
      const response = await proxy(buildRequest('/docs/vi/features'));

      expect(rewritePath(response)).toBeNull();
      expect(redirectPath(response)).toBeNull();
    });

    test('redirects an explicit default-language prefix to the canonical URL', async () => {
      const response = await proxy(buildRequest('/docs/en/features'));

      expect(redirectPath(response)).toBe('/docs/features');
      expect(response.status).toBe(308);
    });

    test('does not treat a docs-like prefix as docs', async () => {
      const response = await proxy(buildRequest('/documents'));

      // `/documents` is a protected resource, not the docs.
      expect(rewritePath(response)).toBeNull();
      expect(redirectPath(response)).toBe(LOGIN_PATH);
    });
  });

  describe('unauthenticated (no session_token)', () => {
    test('redirects a protected route to /login', async () => {
      const response = await proxy(buildRequest(DEFAULT_LOGIN_REDIRECT));

      expect(redirectPath(response)).toBe(LOGIN_PATH);
    });

    test('lets a public auth route render (/login)', async () => {
      const response = await proxy(buildRequest(LOGIN_PATH));

      expect(redirectPath(response)).toBeNull();
    });

    test('lets /forgot-password render', async () => {
      const response = await proxy(buildRequest('/forgot-password'));

      expect(redirectPath(response)).toBeNull();
    });
  });

  describe('authenticated (session_token present)', () => {
    beforeEach(() => {
      withSessionToken(true);
    });

    test('redirects an auth route (/login) to the dashboard', async () => {
      const response = await proxy(buildRequest(LOGIN_PATH));

      expect(redirectPath(response)).toBe(DEFAULT_LOGIN_REDIRECT);
      // Fast path: never validates the cache.
      expect(mockGetCookieCache).not.toHaveBeenCalled();
    });

    test('redirects the root (/) to the dashboard', async () => {
      const response = await proxy(buildRequest('/'));

      expect(redirectPath(response)).toBe(DEFAULT_LOGIN_REDIRECT);
    });

    describe('protected route', () => {
      test('redirects to /login and clears the stale session cookies when the cache is unverifiable', async () => {
        // Keeping the token would bounce /login → dashboard → /login forever
        withSessionCache(null);

        const response = await proxy(
          buildRequest(DEFAULT_LOGIN_REDIRECT, {
            cookies: [
              { name: '__Secure-sgr.session_token' },
              { name: 'sgr.session_data' },
              { name: 'sgr.session_data.0' },
              { name: 'NEXT_LOCALE' },
            ],
          }),
        );

        expect(redirectPath(response)).toBe(LOGIN_PATH);
        expect(response.cookies.getAll()).toEqual([
          expect.objectContaining({
            name: '__Secure-sgr.session_token',
            value: '',
            maxAge: 0,
            secure: true,
          }),
          expect.objectContaining({
            name: 'sgr.session_data',
            maxAge: 0,
            secure: false,
          }),
          expect.objectContaining({ name: 'sgr.session_data.0', maxAge: 0 }),
        ]);
      });

      test('allows access when the role can view the resource', async () => {
        withSessionCache(UserRole.GUEST); // GUEST can view dashboard

        const response = await proxy(buildRequest(DEFAULT_LOGIN_REDIRECT));

        expect(redirectPath(response)).toBeNull();
      });

      test('redirects to /forbidden when the role cannot view the resource', async () => {
        withSessionCache(UserRole.GUEST); // GUEST has no `emails` access

        const response = await proxy(buildRequest('/emails'));

        expect(redirectPath(response)).toBe('/forbidden');
      });

      test('resolves nested paths to their resource via prefix match', async () => {
        withSessionCache(UserRole.PLAYER); // PLAYER can view periodic-testing

        const response = await proxy(
          buildRequest('/periodic-testing/add-result'),
        );

        expect(redirectPath(response)).toBeNull();
      });

      test('applies the resource check to nested paths of a forbidden resource', async () => {
        withSessionCache(UserRole.GUEST); // GUEST has no `emails` access

        const response = await proxy(buildRequest('/emails/compose'));

        expect(redirectPath(response)).toBe('/forbidden');
      });

      test('allows protected paths that map to no known resource', async () => {
        withSessionCache(UserRole.GUEST);

        const response = await proxy(buildRequest('/settings'));

        expect(redirectPath(response)).toBeNull();
      });

      describe('session cache cookie name', () => {
        afterEach(() => {
          vi.unstubAllEnvs();
        });

        test.each([
          ['http://34.21.209.255', false],
          ['https://portal.example.com', true],
        ])('reads it as Better Auth wrote it for %s', async (url, isSecure) => {
          vi.stubEnv('BETTER_AUTH_URL', url);
          withSessionCache(UserRole.GUEST);

          await proxy(buildRequest(DEFAULT_LOGIN_REDIRECT));

          expect(mockGetCookieCache).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ isSecure, strategy: 'jwe' }),
          );
        });

        test("keeps Better Auth's default without a base URL", async () => {
          vi.stubEnv('BETTER_AUTH_URL', '');
          withSessionCache(UserRole.GUEST);

          await proxy(buildRequest(DEFAULT_LOGIN_REDIRECT));

          expect(mockGetCookieCache).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ isSecure: undefined }),
          );
        });
      });

      test('grants SUPER_ADMIN access to any resource', async () => {
        withSessionCache(UserRole.SUPER_ADMIN);

        const response = await proxy(buildRequest('/teams'));

        expect(redirectPath(response)).toBeNull();
      });
    });
  });
});
