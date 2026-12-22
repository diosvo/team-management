import { ESTABLISHED_DATE, NO_EMAIL_DOMAIN } from '@/utils/constants';
import {
  Action,
  AuditVerb,
  CoachPosition,
  PlayerPosition,
  Resource,
  UserRole,
} from '@/utils/enum';

import { recordAudit } from '@/lib/audit';
import { sendPasswordSetup } from '@/lib/password-setup';
import { ACTION_RATE_LIMIT } from '@/lib/rate-limit';

import { revalidate } from '@/actions/cache';
import {
  deletePasswordLinks,
  deleteSessions,
  isHistoryRecorded,
  isPasswordSet,
  selectAccounts,
} from '@/db/account';
import { insertCoach } from '@/db/coach';
import { updateAccountUnlocked } from '@/db/login-attempt';
import { getDbErrorMessage, isUniqueViolation } from '@/db/pg-error';
import { insertPlayer } from '@/db/player';
import { deleteUser, selectUserById, updateUser } from '@/db/user';
import { insertMembership } from '@/db/user-team';
import type { AddUserValues } from '@/schemas/user';
import { MOCK_ACCOUNT } from '@/test/mocks/account';
import { mockWithResource, mockWithResourceAction } from '@/test/mocks/auth';
import { MOCK_TEAM } from '@/test/mocks/team';
import { MOCK_USER, MOCK_USER_INPUT } from '@/test/mocks/user';

import {
  createAccounts,
  getAccounts,
  removeAccount,
  removeLock,
  removeSessions,
  sendPasswordLink,
  updateAccount,
} from './account';

vi.mock('./auth', () => ({
  withResource: mockWithResource,
}));

vi.mock('@/db/account', () => ({
  deletePasswordLinks: vi.fn(),
  deleteSessions: vi.fn(),
  isHistoryRecorded: vi.fn(),
  isPasswordSet: vi.fn(),
  selectAccounts: vi.fn(),
}));

vi.mock('@/db/user', () => ({
  selectUserById: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
}));

vi.mock('@/db/user-team', () => ({
  insertMembership: vi.fn(),
}));

vi.mock('@/db/login-attempt', () => ({
  updateAccountUnlocked: vi.fn(),
}));

vi.mock('@/db/coach', () => ({
  insertCoach: vi.fn(),
}));

vi.mock('@/db/player', () => ({
  insertPlayer: vi.fn(),
}));

vi.mock('@/db/pg-error', () => ({
  getDbErrorMessage: vi.fn(),
  isUniqueViolation: vi.fn(),
}));

vi.mock('@/lib/password-setup', () => ({
  sendPasswordSetup: vi.fn(),
}));

const { mockCreateAuthUser } = vi.hoisted(() => ({
  mockCreateAuthUser: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  default: {
    $context: Promise.resolve({
      internalAdapter: { createUser: mockCreateAuthUser },
    }),
  },
}));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    accounts: vi.fn(),
    roster: vi.fn(),
    user: vi.fn(),
  },
}));

/** Another member of the admin's team. */
const MEMBER = {
  ...MOCK_USER,
  id: MOCK_ACCOUNT.id,
  email: MOCK_ACCOUNT.email,
};

/** A member added without an email. */
const NO_EMAIL_MEMBER = {
  ...MEMBER,
  email: `placeholder@${NO_EMAIL_DOMAIN}`,
};

describe('permissions', () => {
  test('scopes every action to the accounts resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('accounts');
  });

  test.each([
    [['view'], 'list'],
    [['create'], 'invite', ACTION_RATE_LIMIT.accountCreate],
    [['edit'], 'update'],
    [['edit'], 'sendLink', ACTION_RATE_LIMIT.email],
    [['edit'], 'signOut'],
    [['edit'], 'unlock'],
    [['delete'], 'remove'],
  ])('requires %j for %s', (actions, name, ...limit) => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      actions,
      expect.objectContaining({ name }),
      ...limit,
    );
  });
});

describe('Account actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(selectUserById).mockResolvedValue(MEMBER);
  });

  describe('getAccounts', () => {
    test("lists the accounts on the admin's team", async () => {
      vi.mocked(selectAccounts).mockResolvedValue([MOCK_ACCOUNT]);

      expect(await getAccounts()).toEqual([MOCK_ACCOUNT]);
      expect(selectAccounts).toHaveBeenCalledWith(MOCK_TEAM.team_id);
    });
  });

  describe('createAccounts', () => {
    const newUser = {
      id: 'new-user-id',
      createdAt: new Date(),
      updatedAt: new Date(),
      email: MOCK_USER.email,
      emailVerified: false,
      name: MOCK_USER.name,
      image: null,
    };
    const newPlayer: AddUserValues = {
      ...MOCK_USER_INPUT,
      role: UserRole.PLAYER,
      position: PlayerPosition.POINT_GUARD,
    };

    /** Submits `rows` as one batch. */
    const add = (...rows: Array<AddUserValues>) =>
      createAccounts({ users: rows });

    beforeEach(() => {
      mockCreateAuthUser.mockResolvedValue(newUser);
    });

    test('invites a player and opens their membership', async () => {
      const result = await add(newPlayer);

      expect(insertPlayer).toHaveBeenCalledWith({
        id: 'new-user-id',
        position: PlayerPosition.POINT_GUARD,
      });
      expect(insertCoach).not.toHaveBeenCalled();
      expect(insertMembership).toHaveBeenCalledWith(
        'new-user-id',
        MOCK_TEAM.team_id,
        newPlayer.join_date,
      );
      expect(sendPasswordSetup).toHaveBeenCalledWith(MOCK_USER.email);
      expect(revalidate.roster).toHaveBeenCalled();
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Sent an email with instructions',
        data: { failed: [] },
      });
    });

    test('creates the user without a password or non-auth fields', async () => {
      await add({ ...newPlayer, email: 'Dios@Example.COM' });

      const created = mockCreateAuthUser.mock.calls.at(0)?.at(0);
      expect(created).toEqual({
        name: newPlayer.name,
        email: 'dios@example.com',
        role: newPlayer.role,
        state: newPlayer.state,
        team_id: MOCK_TEAM.team_id,
        emailVerified: false,
      });
      expect(created).not.toHaveProperty('password');
      expect(mockCreateAuthUser.mock.calls.at(0)?.at(1)).toEqual({
        method: 'admin',
      });
    });

    test('adds a member without an email under a placeholder', async () => {
      const result = await add({ ...newPlayer, email: '' });

      expect(mockCreateAuthUser).toHaveBeenCalledWith(
        expect.objectContaining({
          email: expect.stringMatching(new RegExp(`@${NO_EMAIL_DOMAIN}$`)),
        }),
        { method: 'admin' },
      );
      expect(sendPasswordSetup).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: `Added ${newUser.name}. Add their email later to invite them.`,
        data: { failed: [] },
      });
    });

    test('treats a missing email like a blank one', async () => {
      await add({ ...newPlayer, email: undefined });

      expect(sendPasswordSetup).not.toHaveBeenCalled();
    });

    test('saves the date of birth separately', async () => {
      await add({ ...newPlayer, dob: '2000-01-31' });

      expect(updateUser).toHaveBeenCalledWith('new-user-id', {
        dob: '2000-01-31',
      });
    });

    test('skips the date of birth when none is given', async () => {
      await add({ ...newPlayer, dob: null });

      expect(updateUser).not.toHaveBeenCalled();
    });

    test('opens the membership from the club founding date without a join_date', async () => {
      await add({ ...newPlayer, join_date: null });

      expect(insertMembership).toHaveBeenCalledWith(
        'new-user-id',
        MOCK_TEAM.team_id,
        ESTABLISHED_DATE,
      );
    });

    test('adds a coach with their coaching position', async () => {
      const result = await add({
        ...MOCK_USER_INPUT,
        role: UserRole.COACH,
        position: CoachPosition.HEAD_COACH,
      });

      expect(insertCoach).toHaveBeenCalledWith({
        id: 'new-user-id',
        position: CoachPosition.HEAD_COACH,
      });
      expect(insertPlayer).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('adds a guest without a player or coach row', async () => {
      await add({ ...MOCK_USER_INPUT, role: UserRole.GUEST });

      expect(insertPlayer).not.toHaveBeenCalled();
      expect(insertCoach).not.toHaveBeenCalled();
    });

    test('reports a taken email in plain words', async () => {
      mockCreateAuthUser.mockRejectedValue(new Error('duplicate'));
      vi.mocked(isUniqueViolation).mockReturnValue(true);

      const result = await add(newPlayer);

      expect(isUniqueViolation).toHaveBeenCalledWith(
        expect.any(Error),
        'user_email_unique',
      );
      expect(sendPasswordSetup).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'This email is already used by another account',
        data: {
          failed: [
            {
              index: 0,
              message: 'This email is already used by another account',
              field: 'email',
            },
          ],
        },
      });
    });

    test('returns the database message on other errors', async () => {
      mockCreateAuthUser.mockRejectedValue(new Error('boom'));
      vi.mocked(isUniqueViolation).mockReturnValue(false);
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'Database error',
        constraint: null,
      });

      const result = await add(newPlayer);

      expect(result).toEqual({
        success: false,
        message: 'Database error',
        data: {
          failed: [{ index: 0, message: 'Database error', field: null }],
        },
      });
    });

    test('deletes the user when a later step fails, so a retry starts clean', async () => {
      vi.mocked(insertMembership).mockRejectedValueOnce(new Error('boom'));
      vi.mocked(isUniqueViolation).mockReturnValue(false);
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'Database error',
        constraint: null,
      });

      const result = await add(newPlayer);

      expect(deleteUser).toHaveBeenCalledWith('new-user-id');
      expect(sendPasswordSetup).not.toHaveBeenCalled();
      expect(revalidate.accounts).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        success: false,
        message: 'Database error',
      });
    });

    test('keeps the member when only the invite email fails', async () => {
      vi.mocked(sendPasswordSetup).mockRejectedValueOnce(new Error('smtp'));

      const result = await add(newPlayer);

      expect(deleteUser).not.toHaveBeenCalled();
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message:
          "Added, but 1 invite email couldn't be sent. Use Send password link on their row.",
        data: { failed: [] },
      });
    });

    describe('batches', () => {
      const second: AddUserValues = {
        ...newPlayer,
        name: 'Second Player',
        email: 'second@example.com',
      };
      const third: AddUserValues = {
        ...newPlayer,
        name: 'Third Player',
        email: '',
      };

      test('adds every row and invites those with an email', async () => {
        const result = await add(newPlayer, second, third);

        expect(mockCreateAuthUser).toHaveBeenCalledTimes(3);
        expect(insertMembership).toHaveBeenCalledTimes(3);
        expect(sendPasswordSetup).toHaveBeenCalledTimes(2);
        expect(recordAudit).toHaveBeenCalledTimes(3);
        expect(revalidate.accounts).toHaveBeenCalledTimes(1);
        expect(result).toEqual({
          success: true,
          message:
            'Added 3 members. Those with an email got a link to set a password.',
          data: { failed: [] },
        });
      });

      test('keeps going past a failed row and reports it by position', async () => {
        mockCreateAuthUser
          .mockResolvedValueOnce(newUser)
          .mockRejectedValueOnce(new Error('duplicate'))
          .mockResolvedValueOnce(newUser);
        vi.mocked(isUniqueViolation).mockReturnValue(true);

        const result = await add(newPlayer, second, third);

        expect(mockCreateAuthUser).toHaveBeenCalledTimes(3);
        expect(revalidate.roster).toHaveBeenCalledTimes(1);
        expect(result).toEqual({
          success: false,
          message:
            'Added 2 of 3 members. Fix the rows left and add them again.',
          data: {
            failed: [
              {
                index: 1,
                message: 'This email is already used by another account',
                field: 'email',
              },
            ],
          },
        });
      });

      test('counts the invites that could not be sent', async () => {
        vi.mocked(sendPasswordSetup)
          .mockRejectedValueOnce(new Error('smtp'))
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error('smtp'));
        const fourth: AddUserValues = {
          ...newPlayer,
          name: 'Fourth Player',
          email: 'fourth@example.com',
        };

        const result = await add(newPlayer, second, third, fourth);

        expect(sendPasswordSetup).toHaveBeenCalledTimes(3);
        expect(result).toMatchObject({
          success: true,
          message:
            "Added, but 2 invite emails couldn't be sent. Use Send password link on their row.",
        });
      });

      test('skips revalidating when no row was added', async () => {
        mockCreateAuthUser.mockRejectedValue(new Error('boom'));
        vi.mocked(isUniqueViolation).mockReturnValue(false);
        vi.mocked(getDbErrorMessage).mockReturnValue({
          message: 'Database error',
          constraint: null,
        });

        const result = await add(newPlayer, second);

        expect(revalidate.accounts).not.toHaveBeenCalled();
        expect(result).toMatchObject({
          success: false,
          message:
            'Added 0 of 2 members. Fix the rows left and add them again.',
        });
      });

      test.each([
        ['no rows', []],
        [
          'a repeated email',
          [second, { ...third, email: 'SECOND@example.com' }],
        ],
        ['too many rows', Array.from({ length: 21 }, () => third)],
      ])('refuses %s before creating anyone', async (_, rows) => {
        const result = await add(...(rows as Array<AddUserValues>));

        expect(mockCreateAuthUser).not.toHaveBeenCalled();
        expect(result).toEqual({
          success: false,
          message: 'Some rows aren’t valid. Check them and try again.',
        });
      });
    });
  });

  describe('team scoping', () => {
    const runs = [
      ['updateAccount', () => updateAccount(MEMBER.id, MEMBER)],
      ['sendPasswordLink', () => sendPasswordLink(MEMBER.id)],
      ['removeSessions', () => removeSessions(MEMBER.id)],
      ['removeLock', () => removeLock(MEMBER.id)],
      ['removeAccount', () => removeAccount(MEMBER.id, 'Added twice')],
    ] as const;

    test.each(runs)('%s 404s for a missing member', async (_, run) => {
      vi.mocked(selectUserById).mockResolvedValue(null);

      await expect(run()).rejects.toThrow('NOT_FOUND');
    });

    test.each(runs)('%s 404s for a member of another team', async (_, run) => {
      vi.mocked(selectUserById).mockResolvedValue({
        ...MEMBER,
        team_id: 'other-team',
      });

      await expect(run()).rejects.toThrow('NOT_FOUND');
      expect(updateUser).not.toHaveBeenCalled();
      expect(deleteUser).not.toHaveBeenCalled();
      expect(deleteSessions).not.toHaveBeenCalled();
      expect(updateAccountUnlocked).not.toHaveBeenCalled();
      expect(sendPasswordSetup).not.toHaveBeenCalled();
    });

    test.each([
      ['updateAccount', () => updateAccount(MOCK_USER.id, MOCK_USER)],
      ['sendPasswordLink', () => sendPasswordLink(MOCK_USER.id)],
      ['removeSessions', () => removeSessions(MOCK_USER.id)],
      ['removeLock', () => removeLock(MOCK_USER.id)],
      ['removeAccount', () => removeAccount(MOCK_USER.id, 'Added twice')],
    ] as const)('%s refuses the admin’s own account', async (_, run) => {
      await expect(run()).rejects.toThrow('FORBIDDEN');
      expect(selectUserById).not.toHaveBeenCalled();
    });
  });

  describe('updateAccount', () => {
    test('refuses invalid values without saving', async () => {
      const result = await updateAccount(MEMBER.id, { name: 'A', email: '' });

      expect(updateUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('saves the name and keeps verification for the same email', async () => {
      const result = await updateAccount(MEMBER.id, {
        name: 'Linh Tran Updated',
        email: MEMBER.email.toUpperCase(),
      });

      expect(updateUser).toHaveBeenCalledWith(MEMBER.id, {
        name: 'Linh Tran Updated',
        email: MEMBER.email,
      });
      expect(deletePasswordLinks).not.toHaveBeenCalled();
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(revalidate.roster).toHaveBeenCalled();
      expect(revalidate.user).toHaveBeenCalledWith(MEMBER.id);
      expect(result).toEqual({
        success: true,
        message: 'Updated account successfully',
      });
    });

    test.each([
      ['blank', ''],
      ['missing', undefined],
    ])('refuses a %s email for a member who has one', async (_, email) => {
      const result = await updateAccount(MEMBER.id, {
        name: MEMBER.name,
        email,
      });

      expect(updateUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: "Enter an email: a member who has one can't go back to none.",
      });
    });

    test('keeps the placeholder when a no-email member stays blank', async () => {
      vi.mocked(selectUserById).mockResolvedValue(NO_EMAIL_MEMBER);

      const result = await updateAccount(MEMBER.id, {
        name: 'Renamed',
        email: '',
      });

      expect(updateUser).toHaveBeenCalledWith(MEMBER.id, {
        name: 'Renamed',
        email: NO_EMAIL_MEMBER.email,
      });
      expect(sendPasswordSetup).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('voids old links and only saves when a password is already set', async () => {
      vi.mocked(isPasswordSet).mockResolvedValue(true);

      const result = await updateAccount(MEMBER.id, {
        name: MEMBER.name,
        email: 'new@example.com',
      });

      expect(updateUser).toHaveBeenCalledWith(MEMBER.id, {
        name: MEMBER.name,
        email: 'new@example.com',
        emailVerified: false,
      });
      expect(deletePasswordLinks).toHaveBeenCalledWith(MEMBER.id);
      expect(sendPasswordSetup).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated account successfully',
      });
    });

    test('sends a fresh link to a new email until a password is set', async () => {
      vi.mocked(selectUserById).mockResolvedValue(NO_EMAIL_MEMBER);
      vi.mocked(isPasswordSet).mockResolvedValue(false);

      const result = await updateAccount(MEMBER.id, {
        name: MEMBER.name,
        email: 'new@example.com',
      });

      expect(sendPasswordSetup).toHaveBeenCalledWith('new@example.com');
      expect(result).toEqual({
        success: true,
        message: 'Sent a password link to new@example.com',
      });
    });

    test('reports a saved change whose link failed to send', async () => {
      vi.mocked(isPasswordSet).mockResolvedValue(false);
      vi.mocked(sendPasswordSetup).mockRejectedValueOnce(new Error('smtp'));

      const result = await updateAccount(MEMBER.id, {
        name: MEMBER.name,
        email: 'new@example.com',
      });

      expect(updateUser).toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message:
          "Saved, but the email couldn't be sent. Try Send password link.",
      });
    });

    test('reports an email used by another account', async () => {
      vi.mocked(updateUser).mockRejectedValueOnce(new Error('duplicate'));
      vi.mocked(isUniqueViolation).mockReturnValue(true);

      const result = await updateAccount(MEMBER.id, {
        name: MEMBER.name,
        email: 'taken@example.com',
      });

      expect(isUniqueViolation).toHaveBeenCalledWith(
        expect.any(Error),
        'user_email_unique',
      );
      expect(result).toEqual({
        success: false,
        message: 'This email is already used by another account',
      });
    });

    test('returns the database message on other errors', async () => {
      vi.mocked(updateUser).mockRejectedValueOnce(new Error('boom'));
      vi.mocked(isUniqueViolation).mockReturnValue(false);
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'Database error',
        constraint: null,
      });

      const result = await updateAccount(MEMBER.id, MEMBER);

      expect(result).toEqual({ success: false, message: 'Database error' });
      expect(revalidate.accounts).not.toHaveBeenCalled();
    });
  });

  describe('sendPasswordLink', () => {
    test("emails a link to the member's address", async () => {
      const result = await sendPasswordLink(MEMBER.id);

      expect(sendPasswordSetup).toHaveBeenCalledWith(MEMBER.email);
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: `Sent a password link to ${MEMBER.email}`,
      });
    });

    test('refuses a member without an email', async () => {
      vi.mocked(selectUserById).mockResolvedValue(NO_EMAIL_MEMBER);

      const result = await sendPasswordLink(MEMBER.id);

      expect(sendPasswordSetup).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: `${MEMBER.name} has no email yet. Add one to send a link.`,
      });
    });

    test('reports a failed send', async () => {
      vi.mocked(sendPasswordSetup).mockRejectedValueOnce(new Error('smtp'));

      const result = await sendPasswordLink(MEMBER.id);

      expect(result).toEqual({
        success: false,
        message: 'Failed to send the email',
      });
    });
  });

  describe('removeSessions', () => {
    test("drops the member's sessions", async () => {
      const result = await removeSessions(MEMBER.id);

      expect(deleteSessions).toHaveBeenCalledWith(MEMBER.id);
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: `Signed ${MEMBER.name} out of every device`,
      });
    });

    test('reports a failure', async () => {
      vi.mocked(deleteSessions).mockRejectedValueOnce(new Error('db'));

      const result = await removeSessions(MEMBER.id);

      expect(result).toEqual({ success: false, message: 'Failed to sign out' });
    });
  });

  describe('removeLock', () => {
    test("lifts the member's lock", async () => {
      const result = await removeLock(MEMBER.id);

      expect(updateAccountUnlocked).toHaveBeenCalledWith(MEMBER.id);
      expect(recordAudit).toHaveBeenCalledWith(MOCK_USER, {
        resource: Resource.ACCOUNTS,
        action: AuditVerb.UNLOCK,
        target_id: MEMBER.id,
      });
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: `Unlocked ${MEMBER.name}'s account`,
      });
    });

    test('reports a failure', async () => {
      vi.mocked(updateAccountUnlocked).mockRejectedValueOnce(new Error('db'));

      const result = await removeLock(MEMBER.id);

      expect(recordAudit).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Failed to unlock the account',
      });
    });
  });

  describe('removeAccount', () => {
    test('deletes a member with no recorded history', async () => {
      vi.mocked(isHistoryRecorded).mockResolvedValue(false);

      const result = await removeAccount(MEMBER.id, 'Added twice');

      expect(deleteUser).toHaveBeenCalledWith(MEMBER.id);
      expect(revalidate.accounts).toHaveBeenCalled();
      expect(revalidate.roster).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Account deleted successfully',
      });
    });

    test('requires a reason and deletes nothing without one', async () => {
      vi.mocked(isHistoryRecorded).mockResolvedValue(false);

      const result = await removeAccount(MEMBER.id, '   ');

      expect(deleteUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Give a reason for deleting this account',
      });
    });

    test('keeps the reason in the audit log', async () => {
      vi.mocked(isHistoryRecorded).mockResolvedValue(false);

      await removeAccount(MEMBER.id, '  Added twice ');

      expect(recordAudit).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          resource: Resource.ACCOUNTS,
          action: Action.DELETE,
          target_id: MEMBER.id,
          reason: 'Added twice',
        }),
      );
    });

    test('keeps a member with recorded history', async () => {
      vi.mocked(isHistoryRecorded).mockResolvedValue(true);

      const result = await removeAccount(MEMBER.id, 'Added twice');

      expect(isHistoryRecorded).toHaveBeenCalledWith(MEMBER.id);
      expect(deleteUser).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: `${MEMBER.name} has recorded history, so they can’t be deleted. Set them to Inactive on their profile instead.`,
      });
    });

    test('reports a failure', async () => {
      vi.mocked(isHistoryRecorded).mockResolvedValue(false);
      vi.mocked(deleteUser).mockRejectedValueOnce(new Error('db'));

      const result = await removeAccount(MEMBER.id, 'Added twice');

      expect(result).toEqual({
        success: false,
        message: 'Failed to delete account',
      });
    });
  });
});
