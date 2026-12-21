import { addMinutes, subMinutes } from 'date-fns';

import db from '@/drizzle';
import {
  mockSelectSuccess,
  mockUpdateReturningSuccess,
  mockUpdateSuccess,
} from '@/test/db-operations';

import {
  selectLockedUntil,
  updateAccountUnlocked,
  updateFailedLogin,
  updateLoginSucceeded,
} from './login-attempt';

vi.mock('@/drizzle', () => ({
  default: {
    select: vi.fn(),
    update: vi.fn(),
  },
}));

const EMAIL = 'Player@Example.com';

describe('selectLockedUntil', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns the unlock time while the account is locked', async () => {
    const lockedUntil = addMinutes(new Date(), 10);
    mockSelectSuccess([{ locked_until: lockedUntil }]);

    expect(await selectLockedUntil(EMAIL)).toEqual(lockedUntil);
  });

  test('returns null once the lock has expired', async () => {
    mockSelectSuccess([{ locked_until: subMinutes(new Date(), 1) }]);

    expect(await selectLockedUntil(EMAIL)).toBeNull();
  });

  test('returns null for an account that was never locked', async () => {
    mockSelectSuccess([{ locked_until: null }]);

    expect(await selectLockedUntil(EMAIL)).toBeNull();
  });

  test('returns null for an unknown email', async () => {
    mockSelectSuccess([]);

    expect(await selectLockedUntil(EMAIL)).toBeNull();
  });
});

describe('updateFailedLogin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const row = {
    name: 'Player',
    email: 'player@example.com',
    failed_login_attempts: 0,
    locked_until: null as Nullable<Date>,
  };

  test('returns the user when this attempt locked the account', async () => {
    const locked = { ...row, locked_until: addMinutes(new Date(), 15) };
    mockUpdateReturningSuccess([locked]);

    expect(await updateFailedLogin(EMAIL)).toEqual(locked);
    expect(db.update).toHaveBeenCalled();
  });

  test('returns null while the failures are below the limit', async () => {
    mockUpdateReturningSuccess([{ ...row, failed_login_attempts: 3 }]);

    expect(await updateFailedLogin(EMAIL)).toBeNull();
  });

  test('returns null for a reset counter without an active lock', async () => {
    mockUpdateReturningSuccess([
      { ...row, locked_until: subMinutes(new Date(), 30) },
    ]);

    expect(await updateFailedLogin(EMAIL)).toBeNull();
  });

  test('returns null for an unknown email', async () => {
    mockUpdateReturningSuccess([]);

    expect(await updateFailedLogin(EMAIL)).toBeNull();
  });

  test('skips an account that is already locked', async () => {
    // The `where` matches no row while the lock is active
    const { mockWhere } = mockUpdateReturningSuccess([]);

    expect(await updateFailedLogin(EMAIL)).toBeNull();
    // drizzle-orm is mocked: `and`/`or` return their arguments
    expect(mockWhere).toHaveBeenCalledWith([
      expect.objectContaining({ type: 'eq', value: EMAIL.toLowerCase() }),
      [
        expect.objectContaining({ type: 'isNull' }),
        expect.objectContaining({ type: 'lte' }),
      ],
    ]);
  });
});

describe('updateLoginSucceeded', () => {
  test('resets the counter and the lock', async () => {
    const { mockSet } = mockUpdateSuccess(undefined);

    await updateLoginSucceeded(EMAIL);

    expect(mockSet).toHaveBeenCalledWith({
      failed_login_attempts: 0,
      locked_until: null,
    });
  });
});

describe('updateAccountUnlocked', () => {
  test('clears the lock and the counter by user id', async () => {
    const { mockSet, mockWhere } = mockUpdateSuccess(undefined);

    await updateAccountUnlocked('user-456');

    expect(mockSet).toHaveBeenCalledWith({
      failed_login_attempts: 0,
      locked_until: null,
    });
    expect(mockWhere).toHaveBeenCalled();
  });
});
