import type { NextRequest } from 'next/server';

import { ApiGuard, enumValues } from '@/utils/enum';

import { apiRoute, type VerifySignature } from '@/lib/api-route';
import { isAuthorizedCron } from '@/lib/request';

import { verifySession } from '@/actions/auth';
import { MOCK_USER } from '@/test/mocks/user';

vi.mock('@/actions/auth', () => ({ verifySession: vi.fn() }));
vi.mock('@/lib/request', () => ({ isAuthorizedCron: vi.fn() }));

const request = (body = '') =>
  ({
    headers: new Headers(),
    text: vi.fn().mockResolvedValue(body),
  }) as unknown as NextRequest;

const NO_PARAMS = { params: Promise.resolve({}) };

const ok = () => new Response('ok');

/** Builds a route for any guard; `verify` only applies to `SIGNED`. */
const routeFor = (
  guard: ApiGuard,
  handler: () => Response,
  verify: VerifySignature = () => true,
) =>
  guard === ApiGuard.SIGNED
    ? apiRoute(guard, verify, handler)
    : apiRoute(guard as typeof ApiGuard.PUBLIC, handler);

describe('apiRoute', () => {
  const mockVerifySession = vi.mocked(verifySession);
  const mockIsAuthorizedCron = vi.mocked(isAuthorizedCron);

  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifySession.mockResolvedValue({ user: MOCK_USER } as never);
    mockIsAuthorizedCron.mockReturnValue(true);
  });

  test.each(enumValues(ApiGuard))(
    '%s calls the handler once the guard passes',
    async (guard) => {
      const handler = vi.fn(ok);

      const response = await routeFor(guard, handler)(request(), NO_PARAMS);

      expect(response.status).toBe(200);
      expect(handler).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining(NO_PARAMS),
      );
    },
  );

  /** How each guard is made to fail (`PUBLIC` never does). */
  const DENY: Record<Exclude<ApiGuard, 'public'>, () => VerifySignature> = {
    [ApiGuard.SESSION]: () => {
      mockVerifySession.mockResolvedValue(null as never);
      return () => true;
    },
    [ApiGuard.CRON]: () => {
      mockIsAuthorizedCron.mockReturnValue(false);
      return () => true;
    },
    [ApiGuard.SIGNED]: () => () => false,
  };

  test.each(enumValues(ApiGuard).filter((guard) => guard !== ApiGuard.PUBLIC))(
    '%s rejects with 401 before the handler',
    async (guard) => {
      const verify = DENY[guard as keyof typeof DENY]();
      const handler = vi.fn(ok);

      const response = await routeFor(
        guard,
        handler,
        verify,
      )(request(), NO_PARAMS);

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: guard === ApiGuard.SIGNED ? 'Invalid signature' : 'Unauthorized',
      });
      expect(handler).not.toHaveBeenCalled();
    },
  );

  test('SESSION passes the signed-in user', async () => {
    const handler = vi.fn(ok);

    await apiRoute(ApiGuard.SESSION, handler)(request(), NO_PARAMS);

    expect(handler).toHaveBeenCalledWith(expect.anything(), {
      ...NO_PARAMS,
      user: MOCK_USER,
    });
  });

  test('SIGNED verifies and passes the raw body', async () => {
    const verify = vi.fn().mockReturnValue(true);
    const handler = vi.fn(ok);

    await apiRoute(
      ApiGuard.SIGNED,
      verify,
      handler,
    )(request('payload'), NO_PARAMS);

    expect(verify).toHaveBeenCalledWith(expect.anything(), 'payload');
    expect(handler).toHaveBeenCalledWith(expect.anything(), {
      ...NO_PARAMS,
      body: 'payload',
    });
  });

  test('SIGNED fails closed when verify is missing at runtime', async () => {
    const handler = vi.fn(ok);

    const untyped = apiRoute as unknown as (
      guard: ApiGuard,
      handler: () => Response,
    ) => (req: NextRequest, ctx: typeof NO_PARAMS) => Promise<Response>;

    const response = await untyped(ApiGuard.SIGNED, handler)(
      request('payload'),
      NO_PARAMS,
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Invalid signature' });
    expect(handler).not.toHaveBeenCalled();
  });
});
