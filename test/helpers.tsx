import { act, waitFor } from '@testing-library/react';
import * as nuqs from 'nuqs';
import { SWRConfig, type SWRResponse } from 'swr';
import type { Mock } from 'vitest';

import type { PermissionsResult } from '@/hooks/use-permissions';
import type { SessionContextValue, SessionUser } from '@/providers/session';

/**
 * @description Common mock for the toaster component used across tests
 * @example
 * ```ts
 * beforeEach(() => {
 *   mockToaster.create.mockClear();
 * });
 * ```
 */
export const mockToaster = {
  create: vi.fn(() => 'toast-id'),
  update: vi.fn(),
  remove: vi.fn(),
  dismiss: vi.fn(),
  promise: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  loading: vi.fn(),
};

/**
 * @description Factory to create toaster mock for vi.mock
 * @example
 * ```ts
 * vi.mock('@/components/ui/toaster', createToasterMock);
 * ```
 */
export const createToasterMock = () => ({
  toaster: mockToaster,
});

/**
 * @description Wrapper component that provides a fresh SWR cache for isolated tests
 * @example
 * ```tsx
 * const { user } = renderWithUI(
 *   withFreshSWR(<MyComponent />)
 * );
 * ```
 */
export const withFreshSWR = (ui: React.ReactElement) => (
  <SWRConfig value={{ provider: () => new Map() }}>{ui}</SWRConfig>
);

/**
 * @description Mock nuqs useQueryStates hook with given values and setter
 * @example
 * ```ts
 * const setParams = mockUseQueryStates({ page: 1, q: 'test' });
 * // In your test, you can verify setParams was called
 * ```
 */
export const mockUseQueryStates = (
  values: Record<string, unknown> = {},
  setter: Mock = vi.fn(),
) => {
  vi.mocked(nuqs.useQueryStates).mockReturnValue([values, setter]);
  return setter;
};

/**
 * Clears mocks before each test and settles act warnings after.
 * @example
 * ```ts
 * describe('MyComponent', () => {
 *   setupTestLifecycle();
 *   // your tests...
 * });
 * ```
 */
export const setupTestLifecycle = () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    // Async act() drains pending promises and their effects; sync act() doesn't
    await act(async () => {});
  });
};

/**
 * Mocks usePermissions; everything defaults to no access.
 * @example
 * ```ts
 * mockUsePermissions.mockReturnValue(createPermissionsMock({ isAdmin: true }));
 * ```
 */
export const createPermissionsMock = (
  permissions: Partial<PermissionsResult> = {},
): PermissionsResult => ({
  isLoading: false,
  isAdmin: false,
  isPlayer: false,
  isCoach: false,
  isGuest: false,
  isCaptain: false,
  can: () => false,
  canAll: () => false,
  canAny: () => false,
  ...permissions,
});

/**
 * Mocks the session context; `isAuthenticated` follows the user.
 * @example
 * ```ts
 * vi.mocked(useSessionContext).mockReturnValue(
 *   createSessionMock({ user: MOCK_SESSION_USER }),
 * );
 * ```
 */
export const createSessionMock = (
  session: Partial<SessionContextValue> = {},
): SessionContextValue => {
  const user: Nullable<SessionUser> = session.user ?? null;

  return {
    isLoading: false,
    isAuthenticated: !!user,
    ...session,
    // Last, so an explicit `user: undefined` still normalises to `null`.
    user,
  };
};

/**
 * Picks the lifecycle callbacks out of a better-auth `fetchOptions` argument.
 * - Inline or nested under `fetchOptions` on the payload.
 * - Casts once, since pages never read the rich context objects.
 * @example
 * ```ts
 * mockSignIn.mockImplementation((_data, options) => {
 *   const { onError, onResponse } = authCallbacks(options);
 *   onError?.({
 *     error: { message: 'Invalid credentials' },
 *     response: mockAuthResponse(401),
 *   });
 *   onResponse?.();
 * });
 * ```
 */
export type AuthCallbacks = {
  onRequest?: () => void;
  onResponse?: () => void;
  onSuccess?: () => void;
  onError?: (context: {
    error: { message?: string; statusText?: string };
    response: AuthErrorResponse;
  }) => void;
};

type AuthErrorResponse = {
  status: number;
  headers: { get: (name: string) => Nullable<string> };
};

export const authCallbacks = (options: unknown): AuthCallbacks => {
  const candidate = (options ?? {}) as AuthCallbacks & {
    fetchOptions?: AuthCallbacks;
  };

  return candidate.fetchOptions ?? candidate;
};

/** Minimal `ErrorContext` response: pages read `status` and `headers.get` only. */
export const mockAuthResponse = (
  status: number,
  headers: Record<string, string> = {},
): AuthErrorResponse => ({
  status,
  headers: { get: (name) => headers[name] ?? null },
});

/**
 * Mocks an SWR response; only `data` and the loading flags matter.
 * @example
 * ```ts
 * vi.mocked(useUserAvatar).mockReturnValue(createSWRMock({ data: null }));
 * ```
 */
export const createSWRMock = <T,>(
  response: Partial<SWRResponse<T, any, any>> = {},
): SWRResponse<T, any, any> =>
  ({
    data: undefined,
    error: undefined,
    isLoading: false,
    isValidating: false,
    mutate: vi.fn(),
    ...response,
  }) as SWRResponse<T, any, any>;

/**
 * Flushes pending promises and their effects inside act().
 * - Prefer `waitFor` when there is a condition to wait on.
 * @example
 * ```ts
 * test('should render', async () => {
 *   const { container } = setup();
 *   await waitForStable();
 *   expect(container).toBeInTheDocument();
 * });
 * ```
 */
export const waitForStable = () => act(async () => {});

export { act, waitFor };
