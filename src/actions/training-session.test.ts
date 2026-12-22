import { SessionStatus, SessionType, UserRole } from '@/utils/enum';

import type { TrainingSearchParams } from '@/lib/nuqs';
import { EMPTY_SCHEDULE_CONTEXT } from '@/lib/schedule';

import { revalidate } from '@/actions/cache';
import { getDbErrorMessage } from '@/db/pg-error';
import { selectScheduleContext, selectTeamSessionsByIds } from '@/db/schedule';
import {
  deleteSession,
  insertSession,
  selectSessions,
  updateSession,
  updateSessions,
} from '@/db/training-session';
import { selectTeamHeadCoach } from '@/db/user';
import type { UpsertSessionSchemaValues } from '@/schemas/training';
import { MOCK_DATE_RANGE } from '@/test/mocks/analytics';
import {
  mockWithAuth,
  mockWithResource,
  mockWithResourceAction,
  resetMockAuthUser,
  setMockAuthUser,
} from '@/test/mocks/auth';
import { MOCK_TEAM } from '@/test/mocks/team';
import {
  MOCK_TRAINING_SESSION,
  MOCK_TRAINING_SESSION_INPUT,
  MOCK_TRAINING_SESSION_RESPONSE,
} from '@/test/mocks/training-sessions';
import { MOCK_COACH_WITH_NAME, MOCK_USER } from '@/test/mocks/user';

import {
  getCoach,
  getSessions,
  publishSessions,
  removeSession,
  updateSessionDetails,
  upsertSession,
} from './training-session';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/training-session', () => ({
  selectSessions: vi.fn(),
  insertSession: vi.fn(),
  updateSession: vi.fn(),
  updateSessions: vi.fn(),
  deleteSession: vi.fn(),
}));

vi.mock('@/db/schedule', () => ({
  selectScheduleContext: vi.fn(),
  selectTeamSessionsByIds: vi.fn(),
}));

vi.mock('@/db/user', () => ({
  selectTeamHeadCoach: vi.fn(),
}));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    sessions: vi.fn(),
  },
}));

const MOCK_SESSION_ID = MOCK_TRAINING_SESSION.session_id;

describe('permissions', () => {
  test('scopes to the training resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('training');
  });

  test('upsertSession requires create and edit actions', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['create', 'edit'],
      expect.objectContaining({ name: 'upsert' }),
    );
  });

  test('publishSessions and updateSessionDetails require edit action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['edit'],
      expect.objectContaining({ name: 'publish' }),
    );
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['edit'],
      expect.objectContaining({ name: 'patch' }),
    );
  });

  test('removeSession requires delete action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['delete'],
      expect.objectContaining({ name: 'remove' }),
    );
  });
});

describe('Training Session Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(selectScheduleContext).mockResolvedValue(EMPTY_SCHEDULE_CONTEXT);
    // Planning details are for staff; viewers have their own test below.
    setMockAuthUser({ ...MOCK_USER, role: UserRole.COACH });
  });

  afterAll(() => {
    resetMockAuthUser();
  });

  describe('getCoach', () => {
    test('returns head coach for the team', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);

      const result = await getCoach();

      expect(selectTeamHeadCoach).toHaveBeenCalled();
      expect(result).toEqual(MOCK_COACH_WITH_NAME);
    });

    test('returns null when no coach is assigned', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(null);

      const result = await getCoach();

      expect(result).toBeNull();
    });
  });

  describe('getSessions', () => {
    const mockParams: TrainingSearchParams = {
      ...MOCK_DATE_RANGE,
      status: [],
      type: [],
      view: 'list',
      page: 1,
      q: '',
    };

    test('calls getSessions with params and attaches checks', async () => {
      vi.mocked(selectSessions).mockResolvedValue(
        MOCK_TRAINING_SESSION_RESPONSE,
      );

      const result = await getSessions(mockParams);

      expect(selectSessions).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        mockParams,
      );
      expect(selectScheduleContext).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        mockParams,
      );
      expect(result).toEqual({
        ...MOCK_TRAINING_SESSION_RESPONSE,
        data: MOCK_TRAINING_SESSION_RESPONSE.data.map((session) => ({
          ...session,
          conflicts: [],
          suggested_venues: [],
        })),
      });
    });

    test('flags conflicts and suggests free venues on a venue clash', async () => {
      const draft = {
        ...MOCK_TRAINING_SESSION_RESPONSE.data[0]!,
        status: SessionStatus.DRAFT,
      };
      vi.mocked(selectSessions).mockResolvedValue({
        ...MOCK_TRAINING_SESSION_RESPONSE,
        data: [draft],
      });
      vi.mocked(selectScheduleContext).mockResolvedValue({
        ...EMPTY_SCHEDULE_CONTEXT,
        roster_size: 10,
        sessions: [
          {
            ...draft,
            session_id: 'other-team-session',
            team_id: 'other-team',
            coach_id: 'other-coach',
            team: { name: 'U18' },
          },
        ],
        locations: [
          { location_id: draft.location_id!, name: 'Main' },
          { location_id: 'free-court', name: 'Free Court' },
        ],
      });

      const { data } = await getSessions(mockParams);

      expect(data[0]!.conflicts.map(({ code }) => code)).toEqual([
        'venue_clash',
        'unpublished',
      ]);
      expect(data[0]!.suggested_venues).toEqual([
        { location_id: 'free-court', name: 'Free Court' },
      ]);
    });

    test('gives viewers published sessions without planning details', async () => {
      setMockAuthUser({ ...MOCK_USER, role: UserRole.PLAYER });
      vi.mocked(selectSessions).mockResolvedValue({
        ...MOCK_TRAINING_SESSION_RESPONSE,
        data: [
          {
            ...MOCK_TRAINING_SESSION_RESPONSE.data[1]!,
            override_reason: 'Shared court',
          },
        ],
      });

      const { data } = await getSessions(mockParams);

      expect(selectSessions).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        mockParams,
        { published: true },
      );
      expect(selectScheduleContext).not.toHaveBeenCalled();
      expect(data[0]).toMatchObject({
        override_reason: null,
        conflicts: [],
        suggested_venues: [],
      });
    });

    test('returns empty response when no sessions exist', async () => {
      const emptyResponse = {
        data: [],
        stats: {
          completed_sessions: 0,
          avg_attendance: 0,
          total_hours: 0,
        },
      };
      vi.mocked(selectSessions).mockResolvedValue(emptyResponse);

      const result = await getSessions(mockParams);

      expect(result).toEqual(emptyResponse);
    });

    test('propagates errors from getSessions', async () => {
      const message = 'Database error';
      vi.mocked(selectSessions).mockRejectedValue(new Error(message));

      await expect(getSessions(mockParams)).rejects.toThrow(message);
    });
  });

  describe('upsertSession', () => {
    const sessionData: UpsertSessionSchemaValues = {
      date: MOCK_TRAINING_SESSION_INPUT.date,
      start_time: MOCK_TRAINING_SESSION_INPUT.start_time,
      end_time: MOCK_TRAINING_SESSION_INPUT.end_time,
      location_id: '11111111-1111-4111-8111-111111111111',
      status: MOCK_TRAINING_SESSION_INPUT.status!,
      type: SessionType.TRAINING,
      min_players: null,
      notes: null,
    };

    test('refuses invalid values without saving', async () => {
      const result = await upsertSession('', {
        ...sessionData,
        min_players: 51,
      });

      expect(insertSession).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('drops fields outside the form', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
      const values = { ...sessionData, team_id: 'other-team' };

      await upsertSession(MOCK_SESSION_ID, values);

      expect(updateSession).toHaveBeenCalledWith(MOCK_SESSION_ID, sessionData);
    });

    test('updates existing session and revalidates cache', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
      vi.mocked(updateSession).mockResolvedValue([MOCK_TRAINING_SESSION]);

      const result = await upsertSession(MOCK_SESSION_ID, sessionData);

      expect(updateSession).toHaveBeenCalledWith(MOCK_SESSION_ID, sessionData);
      expect(insertSession).not.toHaveBeenCalled();
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated training session successfully',
      });
    });

    test('inserts new session when session_id is empty', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
      vi.mocked(insertSession).mockResolvedValue([MOCK_TRAINING_SESSION]);

      const result = await upsertSession('', sessionData);

      expect(insertSession).toHaveBeenCalledWith({
        ...sessionData,
        team_id: MOCK_TRAINING_SESSION_INPUT.team_id,
        coach_id: MOCK_COACH_WITH_NAME.id,
      });
      expect(updateSession).not.toHaveBeenCalled();
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Created training session successfully',
      });
    });

    test('returns error when no coach is assigned to the team', async () => {
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(null);

      const result = await upsertSession(MOCK_SESSION_ID, sessionData);

      expect(insertSession).not.toHaveBeenCalled();
      expect(updateSession).not.toHaveBeenCalled();
      expect(revalidate.sessions).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'No coach assigned to the team',
      });
    });

    test('returns error response when update fails', async () => {
      const errorMessage = 'Update failed';
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
      vi.mocked(updateSession).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await upsertSession(MOCK_SESSION_ID, sessionData);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(revalidate.sessions).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test('returns error response when insert fails', async () => {
      const errorMessage = 'Insert failed';
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
      vi.mocked(insertSession).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await upsertSession('', sessionData);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(revalidate.sessions).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test('handles database constraint errors', async () => {
      const pgError = 'Unique constraint violation';
      vi.mocked(selectTeamHeadCoach).mockResolvedValue(MOCK_COACH_WITH_NAME);
      vi.mocked(updateSession).mockRejectedValue({
        code: '23505',
        detail: 'Duplicate key',
      });
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: pgError,
        constraint: 'unique_session_date',
      });

      const result = await upsertSession(MOCK_SESSION_ID, sessionData);

      expect(result).toEqual({
        success: false,
        message: pgError,
      });
    });
  });

  describe('publishSessions', () => {
    const draft = {
      ...MOCK_TRAINING_SESSION,
      status: SessionStatus.DRAFT,
    };
    const clashing = {
      ...draft,
      session_id: 'other-team-session',
      team_id: 'other-team',
      coach_id: 'other-coach',
      type: SessionType.TRAINING,
      status: SessionStatus.SCHEDULED,
      team: { name: 'U18' },
    };

    test('publishes clean drafts without an override', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([
        draft,
        { ...MOCK_TRAINING_SESSION, session_id: 'done' },
      ]);

      const result = await publishSessions([MOCK_SESSION_ID, 'done']);

      expect(updateSessions).toHaveBeenCalledWith([MOCK_SESSION_ID], {
        status: SessionStatus.SCHEDULED,
        override_reason: null,
      });
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({ success: true, message: 'Published 1 session' });
    });

    test('refuses blocking conflicts without a reason', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([draft]);
      vi.mocked(selectScheduleContext).mockResolvedValue({
        ...EMPTY_SCHEDULE_CONTEXT,
        sessions: [clashing],
      });

      const result = await publishSessions([MOCK_SESSION_ID], '  ');

      expect(updateSessions).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/1 session still has blocking conflicts/);
    });

    test('publishes anyway and keeps the override reason', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([draft]);
      vi.mocked(selectScheduleContext).mockResolvedValue({
        ...EMPTY_SCHEDULE_CONTEXT,
        sessions: [clashing],
      });

      const result = await publishSessions([MOCK_SESSION_ID], 'Shared court');

      expect(updateSessions).toHaveBeenCalledWith([MOCK_SESSION_ID], {
        status: SessionStatus.SCHEDULED,
        override_reason: 'Shared court',
      });
      expect(result.success).toBe(true);
    });

    test('reports database errors', async () => {
      vi.mocked(selectTeamSessionsByIds).mockRejectedValue(new Error('boom'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'boom',
        constraint: null,
      });

      expect(await publishSessions([MOCK_SESSION_ID])).toEqual({
        success: false,
        message: 'boom',
      });
    });

    test('errors when nothing is a draft', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([
        MOCK_TRAINING_SESSION,
      ]);

      const result = await publishSessions([MOCK_SESSION_ID]);

      expect(result).toEqual({
        success: false,
        message: 'No draft sessions to publish',
      });
    });
  });

  describe('updateSessionDetails', () => {
    test('moves a session and reports it clean', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([
        MOCK_TRAINING_SESSION,
      ]);
      vi.mocked(updateSession).mockResolvedValue([
        { ...MOCK_TRAINING_SESSION, date: '2026-12-13' },
      ]);

      const result = await updateSessionDetails(MOCK_SESSION_ID, {
        date: '2026-12-13',
      });

      expect(updateSession).toHaveBeenCalledWith(MOCK_SESSION_ID, {
        date: '2026-12-13',
      });
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({ success: true, message: 'Session updated' });
    });

    test('rejects an end time before the stored start time', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([
        MOCK_TRAINING_SESSION,
      ]);

      const result = await updateSessionDetails(MOCK_SESSION_ID, {
        end_time: '08:00',
      });

      expect(updateSession).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'End time must be after start time',
      });
    });

    test('rejects invalid input before touching the database', async () => {
      const result = await updateSessionDetails(MOCK_SESSION_ID, {
        date: 'not-a-date',
      });

      expect(selectTeamSessionsByIds).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
    });

    test('says what is still blocking after the change', async () => {
      const draft = { ...MOCK_TRAINING_SESSION, status: SessionStatus.DRAFT };
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([draft]);
      // Nothing returned: the checks run on the merged values instead.
      vi.mocked(updateSession).mockResolvedValue([]);
      vi.mocked(selectScheduleContext).mockResolvedValue({
        ...EMPTY_SCHEDULE_CONTEXT,
        sessions: [
          {
            ...draft,
            session_id: 'same-team',
            status: SessionStatus.SCHEDULED,
            team: null,
          },
        ],
      });

      const result = await updateSessionDetails(MOCK_SESSION_ID, {
        end_time: '12:00',
      });

      expect(result.success).toBe(true);
      expect(result.message).toMatch(/1 blocking/);
    });

    test('translates the schema messages', async () => {
      const result = await updateSessionDetails(MOCK_SESSION_ID, {
        start_time: '12:00',
        end_time: '11:00',
      });

      expect(result).toEqual({
        success: false,
        message: 'End time must be after start time',
      });
    });

    test('reports database errors', async () => {
      vi.mocked(selectTeamSessionsByIds).mockRejectedValue(new Error('boom'));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: 'boom',
        constraint: null,
      });

      expect(
        await updateSessionDetails(MOCK_SESSION_ID, { date: '2026-12-13' }),
      ).toEqual({ success: false, message: 'boom' });
    });

    test('errors when the session is not on the team', async () => {
      vi.mocked(selectTeamSessionsByIds).mockResolvedValue([]);

      const result = await updateSessionDetails(MOCK_SESSION_ID, {
        status: SessionStatus.CANCELLED,
      });

      expect(result).toEqual({ success: false, message: 'Session not found' });
    });
  });

  describe('removeSession', () => {
    test('deletes session successfully and revalidates cache', async () => {
      vi.mocked(deleteSession).mockResolvedValue([MOCK_TRAINING_SESSION]);

      const result = await removeSession(MOCK_SESSION_ID);

      expect(deleteSession).toHaveBeenCalledWith(MOCK_SESSION_ID);
      expect(revalidate.sessions).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Training session deleted successfully',
      });
    });

    test('returns error response with short id when delete fails', async () => {
      const errorMessage = 'Delete failed';
      vi.mocked(deleteSession).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await removeSession(MOCK_SESSION_ID);

      expect(deleteSession).toHaveBeenCalledWith(MOCK_SESSION_ID);
      expect(revalidate.sessions).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: `${errorMessage} (id: ${MOCK_SESSION_ID.slice(0, 8)})`,
      });
    });

    test('handles database constraint errors on delete', async () => {
      const pgError = 'Foreign key constraint violation';
      vi.mocked(deleteSession).mockRejectedValue({ code: '23503' });
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: pgError,
        constraint: 'fk_session',
      });

      const result = await removeSession(MOCK_SESSION_ID);

      expect(result).toEqual({
        success: false,
        message: `${pgError} (id: ${MOCK_SESSION_ID.slice(0, 8)})`,
      });
    });
  });
});
