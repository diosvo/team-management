import { AttendanceStatus, UserRole } from '@/utils/enum';

import { audited } from '@/lib/audit';

import { revalidate } from '@/actions/cache';
import {
  deleteAttendance,
  insertAttendance,
  selectAttendances,
  updateAttendance,
} from '@/db/attendance';
import { getDbErrorMessage } from '@/db/pg-error';
import { selectRule } from '@/db/rule';
import {
  MOCK_ATTENDANCE_DATE,
  MOCK_ATTENDANCE_INPUT,
  MOCK_ATTENDANCE_ON_TIME,
  MOCK_ATTENDANCE_RESPONSE,
} from '@/test/mocks/attendance';
import {
  mockWithAuth,
  mockWithResource,
  mockWithResourceAction,
  resetMockAuthUser,
  setMockAuthUser,
} from '@/test/mocks/auth';
import { MOCK_TEAM } from '@/test/mocks/team';
import { MOCK_PLAYER, MOCK_USER } from '@/test/mocks/user';

import {
  getAttendances,
  removeAttendance,
  submitLeave,
  updateStatus,
} from './attendance';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/attendance', () => ({
  selectAttendances: vi.fn(),
  insertAttendance: vi.fn(),
  updateAttendance: vi.fn(),
  deleteAttendance: vi.fn(),
}));

vi.mock('@/db/rule', () => ({ selectRule: vi.fn() }));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    attendances: vi.fn(),
  },
}));

const MOCK_ATTENDANCE_ID = MOCK_ATTENDANCE_ON_TIME.attendance_id;

describe('permissions', () => {
  test('scopes to the attendance resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('attendance');
  });

  test('submitLeave requires create action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['create'],
      expect.objectContaining({ name: 'submit' }),
    );
  });

  test('updateStatus requires edit action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['edit'],
      expect.objectContaining({ name: 'update' }),
    );
  });

  test('removeAttendance requires delete action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['delete'],
      expect.objectContaining({ name: 'remove' }),
    );
  });
});

describe('Attendance Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(resetMockAuthUser);

  const mockResult = {
    rows: [],
    rowCount: 1,
    oid: 0,
    fields: [],
  };

  describe('getAttendances', () => {
    test('calls selectAttendances with team_id and the window', async () => {
      vi.mocked(selectAttendances).mockResolvedValue(MOCK_ATTENDANCE_RESPONSE);
      const range = { from: MOCK_ATTENDANCE_DATE, to: MOCK_ATTENDANCE_DATE };

      const result = await getAttendances(range);

      expect(selectAttendances).toHaveBeenCalledWith(MOCK_TEAM.team_id, range);
      expect(result).toEqual(MOCK_ATTENDANCE_RESPONSE);
    });

    test('propagates errors from selectAttendances', async () => {
      const message = 'Database error';
      const error = new Error(message);
      vi.mocked(selectAttendances).mockRejectedValue(error);

      await expect(
        getAttendances({
          from: MOCK_ATTENDANCE_DATE,
          to: MOCK_ATTENDANCE_DATE,
        }),
      ).rejects.toThrow(message);
    });
  });

  describe('submitLeave', () => {
    // The session user is a player, so leave can only be filed for themselves
    const leaveData = {
      player_id: MOCK_USER.id,
      date: MOCK_ATTENDANCE_INPUT.date,
      status: AttendanceStatus.ABSENT,
      reason: MOCK_ATTENDANCE_INPUT.reason,
    };

    test('refuses invalid values without saving', async () => {
      const result = await submitLeave({
        ...leaveData,
        reason: 'x'.repeat(129),
      });

      expect(insertAttendance).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('records a player’s own request as leave, whatever status is sent', async () => {
      const values = {
        ...leaveData,
        status: AttendanceStatus.ON_TIME,
        session_id: 'session-123',
      };

      await submitLeave(values);

      expect(insertAttendance).toHaveBeenCalledWith(leaveData);
    });

    test('keeps the status a coach marks for a player', async () => {
      setMockAuthUser({ ...MOCK_USER, role: UserRole.COACH });
      // Mark Attendance sends no reason for players who are present
      const values = {
        player_id: MOCK_PLAYER.id,
        date: MOCK_ATTENDANCE_DATE,
        status: AttendanceStatus.ON_TIME,
        reason: undefined,
      };

      await submitLeave(values);

      expect(insertAttendance).toHaveBeenCalledWith(values);
    });

    test('forbids a player from submitting leave for someone else', async () => {
      await expect(
        submitLeave({ ...leaveData, player_id: 'someone-else' }),
      ).rejects.toThrow();

      expect(insertAttendance).not.toHaveBeenCalled();
    });

    test('submits leave successfully and revalidates cache', async () => {
      vi.mocked(insertAttendance).mockResolvedValue([
        { attendance_id: 'new-id' },
      ]);

      const result = await submitLeave(leaveData);

      expect(insertAttendance).toHaveBeenCalledWith(leaveData);
      expect(revalidate.attendances).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Leave request submitted successfully',
      });
    });

    test('returns error when player_id constraint is violated', async () => {
      const errorMessage = 'Invalid or missing player ID';
      vi.mocked(insertAttendance).mockRejectedValue(new Error('FK violation'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'Foreign key violation',
        constraint: 'attendance_player_id_player_id_fk',
      });

      const result = await submitLeave(leaveData);

      expect(revalidate.attendances).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test.each(['unique_player_per_date', 'unique_player_per_session'])(
      'returns error when %s constraint is violated',
      async (constraint) => {
        vi.mocked(insertAttendance).mockRejectedValue(
          new Error('Unique constraint'),
        );
        vi.mocked(getDbErrorMessage).mockReturnValue({
          message: 'Duplicate entry',
          constraint,
        });

        const result = await submitLeave(leaveData);

        const shortId = leaveData.player_id.slice(0, 8);
        expect(revalidate.attendances).not.toHaveBeenCalled();
        expect(result).toEqual({
          success: false,
          message: `${shortId}: Already submitted`,
        });
      },
    );

    test('returns generic error message for other database errors', async () => {
      const errorMessage = 'Database connection failed';
      vi.mocked(insertAttendance).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await submitLeave(leaveData);

      expect(revalidate.attendances).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test('handles non-error exceptions', async () => {
      const errorMessage = 'Unknown error';
      vi.mocked(insertAttendance).mockRejectedValue('Unknown error');
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await submitLeave(leaveData);

      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });
  });

  describe('updateStatus', () => {
    const newStatus = AttendanceStatus.LATE;

    test('refuses invalid values without saving', async () => {
      const result = await updateStatus(
        MOCK_ATTENDANCE_ID,
        'excused' as AttendanceStatus,
      );

      expect(updateAttendance).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('updates attendance status successfully and revalidates cache', async () => {
      vi.mocked(updateAttendance).mockResolvedValue({
        ...mockResult,
        command: 'UPDATE',
      });

      const result = await updateStatus(MOCK_ATTENDANCE_ID, newStatus);

      expect(updateAttendance).toHaveBeenCalledWith(MOCK_ATTENDANCE_ID, {
        status: newStatus,
      });
      expect(revalidate.attendances).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated attendance status successfully',
      });
    });

    test('keeps the team rule version the status is judged against', async () => {
      const rule_updated_at = new Date('2026-11-01T00:00:00Z');
      vi.mocked(selectRule).mockResolvedValue({
        rule_content: 'Be on time',
        rule_updated_at,
      });

      await updateStatus(MOCK_ATTENDANCE_ID, newStatus);

      expect(selectRule).toHaveBeenCalledWith(MOCK_USER.team_id);
      expect(audited).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          resource: 'attendance',
          id: MOCK_ATTENDANCE_ID,
          rule_version: rule_updated_at,
        }),
        expect.any(Function),
      );
    });

    test('returns error response when update fails', async () => {
      const errorMessage = 'Update failed';
      vi.mocked(updateAttendance).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await updateStatus(MOCK_ATTENDANCE_ID, newStatus);

      const shortId = MOCK_ATTENDANCE_ID.slice(0, 8);
      expect(revalidate.attendances).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: `${errorMessage} (id: ${shortId})`,
      });
    });

    test('handles non-error exceptions', async () => {
      const errorMessage = 'Unknown error';
      vi.mocked(updateAttendance).mockRejectedValue('Unknown error');
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await updateStatus(MOCK_ATTENDANCE_ID, newStatus);

      const shortId = MOCK_ATTENDANCE_ID.slice(0, 8);
      expect(result).toEqual({
        success: false,
        message: `${errorMessage} (id: ${shortId})`,
      });
    });
  });

  describe('removeAttendance', () => {
    test('deletes attendance successfully and revalidates cache', async () => {
      vi.mocked(deleteAttendance).mockResolvedValue({
        ...mockResult,
        command: 'DELETE',
      });

      const result = await removeAttendance(MOCK_ATTENDANCE_ID);

      expect(deleteAttendance).toHaveBeenCalledWith(MOCK_ATTENDANCE_ID);
      expect(revalidate.attendances).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Deleted attendance record successfully',
      });
    });

    test('returns error response when delete fails', async () => {
      const errorMessage = 'Delete failed';
      vi.mocked(deleteAttendance).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await removeAttendance(MOCK_ATTENDANCE_ID);

      const shortId = MOCK_ATTENDANCE_ID.slice(0, 8);
      expect(deleteAttendance).toHaveBeenCalledWith(MOCK_ATTENDANCE_ID);
      expect(revalidate.attendances).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: `${errorMessage} (id: ${shortId})`,
      });
    });

    test('handles database constraint errors', async () => {
      const errorMessage = 'Foreign key constraint violation';
      vi.mocked(deleteAttendance).mockRejectedValue({
        code: '23503',
        detail: 'FK error',
      });
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: 'fk_constraint',
      });

      const result = await removeAttendance(MOCK_ATTENDANCE_ID);

      const shortId = MOCK_ATTENDANCE_ID.slice(0, 8);
      expect(result).toEqual({
        success: false,
        message: `${errorMessage} (id: ${shortId})`,
      });
    });

    test('handles non-error exceptions', async () => {
      const errorMessage = 'Unknown error';
      vi.mocked(deleteAttendance).mockRejectedValue('Unknown error');
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await removeAttendance(MOCK_ATTENDANCE_ID);

      const shortId = MOCK_ATTENDANCE_ID.slice(0, 8);
      expect(result).toEqual({
        success: false,
        message: `${errorMessage} (id: ${shortId})`,
      });
    });
  });
});
