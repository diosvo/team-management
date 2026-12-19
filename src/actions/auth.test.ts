import { headers } from 'next/headers';
import { forbidden, redirect, RedirectType } from 'next/navigation';

import { Resource, UserRole } from '@/utils/enum';

import { auditContext, recordAudit } from '@/lib/audit';
import auth from '@/lib/auth';
import { ACTION_RATE_LIMIT } from '@/lib/rate-limit';

import { LOGIN_PATH } from '@/routes';
import { MOCK_PLAYER, MOCK_USER } from '@/test/mocks/user';

import { verifySession, withAuth, withResource } from './auth';

type MockHeaders = Awaited<ReturnType<typeof headers>>;
export type Session = typeof auth.$Infer.Session;

const createMockSession = (): Session => ({
  session: {
    id: 'session-123',
    createdAt: new Date(),
    updatedAt: new Date(),
    userId: MOCK_USER.id,
    expiresAt: new Date(Date.now() + 60000),
    token: 'test-token',
    ipAddress: null,
    userAgent: 'vitest',
  },
  user: {
    ...MOCK_USER,
    ...MOCK_PLAYER,
  },
});

vi.mock('@/lib/auth', () => ({
  default: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

describe('Auth Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('verifySession', () => {
    test('returns the session when it exists', async () => {
      const mockSession = createMockSession();
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession);

      await expect(verifySession()).resolves.toEqual(mockSession);
    });

    test('returns null when no session exists', async () => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(null);

      await expect(verifySession()).resolves.toBeNull();
    });

    test('returns null when session exists but user is missing', async () => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue({
        ...createMockSession(),
        user: undefined,
      } as never);

      await expect(verifySession()).resolves.toBeNull();
    });
  });

  describe('withAuth', () => {
    test('calls server action with user when session exists', async () => {
      const mockSession = createMockSession();
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession);

      const mockServerAction = vi.fn().mockResolvedValue({ success: true });
      const wrappedAction = withAuth(mockServerAction);

      const result = await wrappedAction('arg1', 'arg2');

      expect(mockServerAction).toHaveBeenCalledWith(
        { ...MOCK_USER, ...MOCK_PLAYER },
        'arg1',
        'arg2',
      );
      expect(result).toEqual({ success: true });
      expect(redirect).not.toHaveBeenCalled();
    });

    test('redirects to login when no session exists', async () => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(null);

      const mockServerAction = vi.fn();
      const wrappedAction = withAuth(mockServerAction);

      await expect(wrappedAction()).rejects.toThrow('NEXT_REDIRECT');

      expect(mockServerAction).not.toHaveBeenCalled();
      expect(redirect).toHaveBeenCalledWith(LOGIN_PATH, RedirectType.replace);
    });

    test('redirects to login when session exists but user is missing', async () => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(null);

      const mockServerAction = vi.fn();
      const wrappedAction = withAuth(mockServerAction);

      await expect(wrappedAction()).rejects.toThrow('NEXT_REDIRECT');

      expect(mockServerAction).not.toHaveBeenCalled();
      expect(redirect).toHaveBeenCalledWith(LOGIN_PATH, RedirectType.replace);
    });

    test('passes through return value from server action', async () => {
      const mockSession = createMockSession();
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession);

      const expectedResult = { data: 'test', count: 42 };
      const mockServerAction = vi.fn().mockResolvedValue(expectedResult);
      const wrappedAction = withAuth(mockServerAction);

      const result = await wrappedAction();

      expect(result).toEqual(expectedResult);
    });

    test('passes through multiple arguments of different types', async () => {
      const mockSession = createMockSession();
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession);

      const mockServerAction = vi.fn().mockResolvedValue('success');
      const wrappedAction = withAuth(mockServerAction);

      const arg1 = 'string-arg';
      const arg2 = 123;
      const arg3 = { key: 'value' };
      const arg4 = ['array', 'items'];

      await wrappedAction(arg1, arg2, arg3, arg4);

      expect(mockServerAction).toHaveBeenCalledWith(
        { ...MOCK_USER, ...MOCK_PLAYER },
        arg1,
        arg2,
        arg3,
        arg4,
      );
    });

    test('propagates errors from server action', async () => {
      const mockSession = createMockSession();
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession);

      const error = new Error('Server action failed');
      const mockServerAction = vi.fn().mockRejectedValue(error);
      const wrappedAction = withAuth(mockServerAction);

      await expect(wrappedAction()).rejects.toThrow('Server action failed');
    });

    test('handles session check error gracefully', async () => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockRejectedValue(
        new Error('Session fetch failed'),
      );

      const mockServerAction = vi.fn();
      const wrappedAction = withAuth(mockServerAction);

      await expect(wrappedAction()).rejects.toThrow('Session fetch failed');
      expect(mockServerAction).not.toHaveBeenCalled();
    });
  });

  describe('withResource', () => {
    const roster = withResource(Resource.ROSTER);

    test('calls the server action when the user has every required permission', async () => {
      const mockSession = {
        ...createMockSession(),
        user: { ...MOCK_USER, role: UserRole.SUPER_ADMIN },
      };
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession as never);

      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const action = roster(['create', 'edit'], mockServerAction);

      const result = await action();

      expect(mockServerAction).toHaveBeenCalledWith(mockSession.user);
      expect(result).toBe('ok');
      expect(forbidden).not.toHaveBeenCalled();
    });

    test('accepts a single action shorthand', async () => {
      const mockSession = {
        ...createMockSession(),
        user: { ...MOCK_USER, role: UserRole.SUPER_ADMIN },
      };
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession as never);

      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const action = roster('view', mockServerAction);

      await action();

      expect(mockServerAction).toHaveBeenCalled();
    });

    test('calls forbidden when the user lacks a required permission', async () => {
      const mockSession = {
        ...createMockSession(),
        user: { ...MOCK_USER, role: UserRole.GUEST },
      };
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession as never);

      const mockServerAction = vi.fn();
      const action = roster(['create'], mockServerAction);

      await expect(action()).rejects.toThrow('FORBIDDEN');

      expect(forbidden).toHaveBeenCalled();
      expect(mockServerAction).not.toHaveBeenCalled();
    });

    test('redirects to login before checking permissions when unauthenticated', async () => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(null);

      const mockServerAction = vi.fn();
      const action = roster('view', mockServerAction);

      await expect(action()).rejects.toThrow('NEXT_REDIRECT');

      expect(redirect).toHaveBeenCalledWith(LOGIN_PATH, RedirectType.replace);
      expect(mockServerAction).not.toHaveBeenCalled();
    });

    test('defaults is_captain to false when missing from the session user', async () => {
      const mockSession = {
        ...createMockSession(),
        user: { ...MOCK_USER, role: UserRole.PLAYER, is_captain: undefined },
      };
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue(mockSession as never);

      const mockServerAction = vi.fn();
      const action = roster(['create'], mockServerAction);

      await expect(action()).rejects.toThrow('FORBIDDEN');
    });
  });

  describe('rate limiting', () => {
    const roster = withResource(Resource.ROSTER);
    const RULE = { window: 60, max: 2 };
    const LIMITED = {
      success: false,
      message: 'Too many requests. Try again in 1 minute.',
    };

    const signInAs = (role: UserRole, id = MOCK_USER.id) => {
      vi.mocked(headers).mockResolvedValue(new Headers() as MockHeaders);
      vi.mocked(auth.api.getSession).mockResolvedValue({
        ...createMockSession(),
        user: { ...MOCK_USER, id, role },
      } as never);
    };

    const callTimes = async (action: () => Promise<unknown>, times: number) => {
      for (let i = 0; i < times; i++) await action();
    };

    test('limits create/edit/delete actions per user with the mutation budget', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const action = roster(['edit'], mockServerAction);

      await callTimes(action, ACTION_RATE_LIMIT.mutation.max);

      await expect(action()).resolves.toEqual(LIMITED);
      expect(mockServerAction).toHaveBeenCalledTimes(
        ACTION_RATE_LIMIT.mutation.max,
      );
    });

    test('keeps one budget per resource', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const mockServerAction = vi.fn().mockResolvedValue('ok');

      await callTimes(
        roster(['create'], mockServerAction),
        ACTION_RATE_LIMIT.mutation.max,
      );

      await expect(
        withResource(Resource.MATCHES)(['create'], mockServerAction)(),
      ).resolves.toBe('ok');
    });

    test('keeps one budget per user', async () => {
      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const action = roster(['delete'], mockServerAction, RULE);

      signInAs(UserRole.SUPER_ADMIN);
      await callTimes(action, RULE.max);
      await expect(action()).resolves.toEqual(LIMITED);

      signInAs(UserRole.SUPER_ADMIN, 'another-user');
      await expect(action()).resolves.toBe('ok');
    });

    test('never limits view-only actions', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const action = roster('view', mockServerAction);

      await callTimes(action, ACTION_RATE_LIMIT.mutation.max + 1);

      expect(mockServerAction).toHaveBeenCalledTimes(
        ACTION_RATE_LIMIT.mutation.max + 1,
      );
    });

    test('skips the limit when the action opts out', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const mockServerAction = vi.fn().mockResolvedValue([]);
      const action = roster(['create'], mockServerAction, false);

      await callTimes(action, ACTION_RATE_LIMIT.mutation.max + 1);

      await expect(action()).resolves.toEqual([]);
    });

    test('shares a scoped budget across resources', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const scoped = { ...RULE, scope: 'upload' };

      await callTimes(roster(['edit'], mockServerAction, scoped), RULE.max);

      await expect(
        withResource(Resource.TEAMS)(['edit'], mockServerAction, scoped)(),
      ).resolves.toEqual(LIMITED);
    });

    test('checks permissions before spending the budget', async () => {
      signInAs(UserRole.GUEST);
      const action = roster(['create'], vi.fn(), { ...RULE, max: 1 });

      await expect(action()).rejects.toThrow('FORBIDDEN');
      await expect(action()).rejects.toThrow('FORBIDDEN');
    });

    test('withAuth limits only when given a rule', async () => {
      signInAs(UserRole.PLAYER);
      const mockServerAction = vi.fn().mockResolvedValue('ok');
      const limited = withAuth(mockServerAction, RULE);
      const unlimited = withAuth(mockServerAction);

      await callTimes(limited, RULE.max);

      await expect(limited()).resolves.toEqual(LIMITED);
      await expect(unlimited()).resolves.toBe('ok');
    });
  });
  describe('audit log', () => {
    const roster = withResource(Resource.ROSTER);

    const signInAs = (role: UserRole, forwardedFor?: string) => {
      vi.mocked(headers).mockResolvedValue(
        new Headers(
          forwardedFor ? { 'x-forwarded-for': forwardedFor } : {},
        ) as MockHeaders,
      );
      vi.mocked(auth.api.getSession).mockResolvedValue({
        ...createMockSession(),
        user: { ...MOCK_USER, role },
      } as never);
    };

    test('runs each call in its own context with the session and client IP', async () => {
      signInAs(UserRole.SUPER_ADMIN, '203.0.113.7, 10.0.0.2');

      await withAuth(vi.fn().mockResolvedValue('ok'))();

      expect(auditContext.run).toHaveBeenCalledWith(
        {
          request_id: expect.any(String),
          session_id: 'session-123',
          ip: '203.0.113.7',
        },
        expect.any(Function),
      );
    });

    test('leaves the IP empty without a forwarded header', async () => {
      signInAs(UserRole.SUPER_ADMIN);

      await withAuth(vi.fn().mockResolvedValue('ok'))();

      expect(auditContext.run).toHaveBeenCalledWith(
        expect.objectContaining({ ip: undefined }),
        expect.any(Function),
      );
    });

    test('records a denied write', async () => {
      signInAs(UserRole.GUEST);

      await expect(roster(['create', 'edit'], vi.fn())()).rejects.toThrow(
        'FORBIDDEN',
      );

      expect(recordAudit).toHaveBeenCalledWith(
        expect.objectContaining({ role: UserRole.GUEST }),
        {
          resource: 'roster',
          action: ['create', 'edit'],
          status: 'forbidden',
        },
      );
    });

    test("records a write the action's own check denies", async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const action = roster(['edit'], async () => forbidden());

      await expect(action()).rejects.toThrow('FORBIDDEN');

      expect(recordAudit).toHaveBeenCalledTimes(1);
      expect(recordAudit).toHaveBeenCalledWith(expect.anything(), {
        resource: 'roster',
        action: ['edit'],
        status: 'forbidden',
      });
    });

    test('passes other errors through without recording', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const action = roster(['edit'], vi.fn().mockRejectedValue(null));

      await expect(action()).rejects.toBeNull();

      expect(recordAudit).not.toHaveBeenCalled();
    });

    test('does not record a read the action denies', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const action = roster('view', async () => forbidden(), false);

      await expect(action()).rejects.toThrow('FORBIDDEN');

      expect(recordAudit).not.toHaveBeenCalled();
    });

    test('does not record a denied read', async () => {
      signInAs(UserRole.GUEST);

      await expect(
        withResource(Resource.ACCOUNTS)('view', vi.fn())(),
      ).rejects.toThrow('FORBIDDEN');

      expect(recordAudit).not.toHaveBeenCalled();
    });

    test('records a write that ran out of budget', async () => {
      signInAs(UserRole.SUPER_ADMIN);
      const action = roster(['edit'], vi.fn().mockResolvedValue('ok'));

      for (let i = 0; i < ACTION_RATE_LIMIT.mutation.max; i++) await action();
      await action();

      expect(recordAudit).toHaveBeenCalledTimes(1);
      expect(recordAudit).toHaveBeenCalledWith(expect.anything(), {
        resource: 'roster',
        action: ['edit'],
        status: 'rate_limited',
      });
    });
  });
});
