import { and, asc, eq } from 'drizzle-orm';
import { head } from 'es-toolkit';

import { COMING_UP_LIMIT } from '@/utils/constants';
import { MatchStatus, SessionStatus } from '@/utils/enum';

import db from '@/drizzle';
import { MatchTable, TrainingSessionTable } from '@/drizzle/schema';
import { AttendanceTable } from '@/drizzle/schema/attendance';
import { mockSelectFailure, mockSelectSuccess } from '@/test/db-operations';
import {
  MOCK_ABSENCE_REASONS,
  MOCK_ATTENDANCE_HISTORY,
  MOCK_DATE_RANGE,
  MOCK_PLAYER_RECORDS_MANY_NEED_ATTENTION,
  MOCK_PLAYER_RECORDS_MANY_TOP,
  MOCK_PLAYER_RECORDS_NEED_ATTENTION,
  MOCK_PLAYER_RECORDS_TOP_PERFORMERS,
  MOCK_PLAYERS_ATTENDANCE_SUMMARY,
} from '@/test/mocks/analytics';
import { MOCK_TEAM } from '@/test/mocks/team';

import {
  selectAbsenceRate,
  selectMostCommonAbsenceReasons,
  selectOnLeaveCount,
  selectPlayerAbsences,
  selectPlayersAttendanceSummary,
  selectTeamAttendanceHistory,
  selectUpcomingMatches,
  selectUpcomingSessions,
} from './analytics';
import { fromNow } from './utils';

vi.mock('@/drizzle', () => ({
  default: {
    select: vi.fn(),
    query: {
      MatchTable: {
        findMany: vi.fn(),
      },
      TrainingSessionTable: {
        findMany: vi.fn(),
      },
    },
  },
}));

vi.mock('@/drizzle/schema', () => ({
  MatchTable: {
    home_team: 'home_team',
    status: 'status',
    date: 'date',
    time: 'time',
  },
  TrainingSessionTable: {
    team_id: 'team_id',
    status: 'status',
    date: 'date',
    start_time: 'start_time',
  },
  UserTable: {
    id: 'id',
    name: 'name',
    email: 'email',
    team_id: 'team_id',
  },
}));

vi.mock('@/drizzle/schema/attendance', () => ({
  AttendanceTable: {
    date: 'date',
    status: 'status',
    reason: 'reason',
    player_id: 'player_id',
    updated_at: 'updated_at',
  },
}));

describe('selectUpcomingMatches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('reads the next five scheduled matches from today on', async () => {
    const upcoming = [{ match_id: 'match-1' }];
    vi.mocked(db.query.MatchTable.findMany).mockResolvedValue(
      upcoming as never,
    );

    await expect(selectUpcomingMatches(MOCK_TEAM.team_id)).resolves.toEqual(
      upcoming,
    );

    expect(db.query.MatchTable.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        // Cancelled and already-completed fixtures are not "upcoming".
        where: and(
          eq(MatchTable.home_team, MOCK_TEAM.team_id),
          eq(MatchTable.status, MatchStatus.SCHEDULED),
          fromNow(MatchTable.date),
        ),
        orderBy: [asc(MatchTable.date), asc(MatchTable.time)],
        limit: COMING_UP_LIMIT,
      }),
    );
  });

  test('returns an empty list when the query fails', async () => {
    vi.mocked(db.query.MatchTable.findMany).mockRejectedValue(
      new Error('Query failed'),
    );

    await expect(selectUpcomingMatches(MOCK_TEAM.team_id)).resolves.toEqual([]);
  });
});

describe('selectUpcomingSessions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('reads the next five scheduled sessions from today on', async () => {
    const upcoming = [{ session_id: 'session-1' }];
    vi.mocked(db.query.TrainingSessionTable.findMany).mockResolvedValue(
      upcoming as never,
    );

    await expect(selectUpcomingSessions(MOCK_TEAM.team_id)).resolves.toEqual(
      upcoming,
    );

    expect(db.query.TrainingSessionTable.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: and(
          eq(TrainingSessionTable.team_id, MOCK_TEAM.team_id),
          eq(TrainingSessionTable.status, SessionStatus.SCHEDULED),
          fromNow(TrainingSessionTable.date),
        ),
        orderBy: [
          asc(TrainingSessionTable.date),
          asc(TrainingSessionTable.start_time),
        ],
        limit: COMING_UP_LIMIT,
      }),
    );
  });

  test('returns an empty list when the query fails', async () => {
    vi.mocked(db.query.TrainingSessionTable.findMany).mockRejectedValue(
      new Error('Query failed'),
    );

    await expect(selectUpcomingSessions(MOCK_TEAM.team_id)).resolves.toEqual(
      [],
    );
  });
});

describe('selectTeamAttendanceHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns attendance history when database query succeeds', async () => {
    const {
      mockFrom,
      mockInnerJoin,
      mockWhereWithGroupBy,
      mockGroupBy,
      mockOrderBy,
    } = mockSelectSuccess(MOCK_ATTENDANCE_HISTORY);

    const result = await selectTeamAttendanceHistory(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result).toEqual(MOCK_ATTENDANCE_HISTORY);
    // Verify query construction
    expect(db.select).toHaveBeenCalled();
    expect(mockFrom).toHaveBeenCalledWith(AttendanceTable);
    expect(mockInnerJoin).toHaveBeenCalled();
    expect(mockWhereWithGroupBy).toHaveBeenCalled();
    expect(mockGroupBy).toHaveBeenCalledWith(AttendanceTable.date);
    expect(mockOrderBy).toHaveBeenCalled();
  });

  test.each([
    {
      description: 'fails',
      mockError: new Error('Database error'),
    },
    {
      description: 'throws non-error exceptions',
      mockError: 'Unknown error',
    },
  ])(
    'returns empty array when database query $description',
    async ({ mockError }) => {
      mockSelectFailure(mockError);

      const result = await selectTeamAttendanceHistory(
        MOCK_TEAM.team_id,
        MOCK_DATE_RANGE,
      );

      expect(result).toEqual([]);
    },
  );
});

describe('selectPlayersAttendanceSummary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns players attendance summary when database query succeeds', async () => {
    const {
      mockFrom,
      mockInnerJoin,
      mockWhereWithGroupBy,
      mockGroupBy,
      mockHaving: mockTopHaving,
    } = mockSelectSuccess(MOCK_PLAYERS_ATTENDANCE_SUMMARY.top_performers);
    const { mockHaving: mockNeedAttentionHaving } = mockSelectSuccess(
      MOCK_PLAYERS_ATTENDANCE_SUMMARY.need_attention,
    );

    const result = await selectPlayersAttendanceSummary(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result).toEqual(MOCK_PLAYERS_ATTENDANCE_SUMMARY);
    // Verify query construction
    expect(db.select).toHaveBeenCalled();
    expect(mockFrom).toHaveBeenCalledWith(AttendanceTable);
    expect(mockInnerJoin).toHaveBeenCalled();
    expect(mockWhereWithGroupBy).toHaveBeenCalled();
    expect(mockGroupBy).toHaveBeenCalled();

    // The mock doesn't run `having` predicates: call them directly
    const [topHaving] = head(mockTopHaving.mock.calls)!;
    expect(topHaving({ attendance_rate: 80 } as never)).toEqual({
      field: 80,
      value: 80,
      type: 'gte',
    });
    const [needAttentionHaving] = head(mockNeedAttentionHaving.mock.calls)!;
    expect(needAttentionHaving({ attendance_rate: 40 } as never)).toEqual({
      field: 40,
      value: 50,
      type: 'lt',
    });
  });

  test('filters top performers correctly (attendance_rate >= 80)', async () => {
    mockSelectSuccess(MOCK_PLAYER_RECORDS_TOP_PERFORMERS);
    mockSelectSuccess([]);

    const result = await selectPlayersAttendanceSummary(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result.top_performers).toHaveLength(2);
    expect(result.top_performers[0]?.attendance_rate).toBeGreaterThanOrEqual(
      80,
    );
    expect(result.top_performers[1]?.attendance_rate).toBeGreaterThanOrEqual(
      80,
    );
  });

  test('filters need attention correctly (attendance_rate < 50)', async () => {
    mockSelectSuccess([]);
    mockSelectSuccess(MOCK_PLAYER_RECORDS_NEED_ATTENTION);

    const result = await selectPlayersAttendanceSummary(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result.need_attention).toHaveLength(2);
    expect(result.need_attention[0]?.attendance_rate).toBeLessThan(50);
    expect(result.need_attention[1]?.attendance_rate).toBeLessThan(50);
  });

  test('limits top performers to 3 players', async () => {
    mockSelectSuccess(MOCK_PLAYER_RECORDS_MANY_TOP);
    mockSelectSuccess([]);

    const result = await selectPlayersAttendanceSummary(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result.top_performers.length).toBeLessThanOrEqual(3);
  });

  test('limits need attention to 3 players', async () => {
    mockSelectSuccess([]);
    mockSelectSuccess(MOCK_PLAYER_RECORDS_MANY_NEED_ATTENTION);

    const result = await selectPlayersAttendanceSummary(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result.need_attention.length).toBeLessThanOrEqual(3);
  });

  test.each([
    {
      description: 'fails',
      mockError: new Error('Database error'),
    },
    {
      description: 'throws non-error exceptions',
      mockError: 'Unknown error',
    },
  ])(
    'returns default empty arrays when database query $description',
    async ({ mockError }) => {
      mockSelectFailure(mockError);

      const result = await selectPlayersAttendanceSummary(
        MOCK_TEAM.team_id,
        MOCK_DATE_RANGE,
      );

      expect(result).toEqual({
        top_performers: [],
        need_attention: [],
      });
    },
  );
});

describe('selectMostCommonAbsenceReasons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns absence reasons when database query succeeds', async () => {
    const {
      mockFrom,
      mockInnerJoin,
      mockWhereWithGroupBy,
      mockGroupBy,
      mockOrderBy,
      mockLimit,
    } = mockSelectSuccess(MOCK_ABSENCE_REASONS);

    const result = await selectMostCommonAbsenceReasons(
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE,
    );

    expect(result).toEqual(MOCK_ABSENCE_REASONS);
    // Verify query construction
    expect(db.select).toHaveBeenCalled();
    expect(mockFrom).toHaveBeenCalledWith(AttendanceTable);
    expect(mockInnerJoin).toHaveBeenCalled();
    expect(mockWhereWithGroupBy).toHaveBeenCalled();
    expect(mockGroupBy).toHaveBeenCalled();
    expect(mockOrderBy).toHaveBeenCalled();
    expect(mockLimit).toHaveBeenCalledWith(5);
  });

  test('limits results to 5 reasons', async () => {
    const { mockLimit } = mockSelectSuccess(MOCK_ABSENCE_REASONS);

    await selectMostCommonAbsenceReasons(MOCK_TEAM.team_id, MOCK_DATE_RANGE);

    expect(mockLimit).toHaveBeenCalledWith(5);
  });

  test.each([
    {
      description: 'fails',
      mockError: new Error('Database error'),
    },
    {
      description: 'throws non-error exceptions',
      mockError: 'Unknown error',
    },
  ])(
    'returns empty array when database query $description',
    async ({ mockError }) => {
      mockSelectFailure(mockError);

      const result = await selectMostCommonAbsenceReasons(
        MOCK_TEAM.team_id,
        MOCK_DATE_RANGE,
      );

      expect(result).toEqual([]);
    },
  );
});

describe('selectOnLeaveCount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('counts the team players marked temporarily absent', async () => {
    const { mockFrom, mockWhere } = mockSelectSuccess([{ count: 2 }]);

    await expect(selectOnLeaveCount(MOCK_TEAM.team_id)).resolves.toBe(2);
    expect(mockFrom).toHaveBeenCalled();
    expect(mockWhere).toHaveBeenCalled();
  });

  test('returns 0 when nothing comes back', async () => {
    mockSelectSuccess([]);

    await expect(selectOnLeaveCount(MOCK_TEAM.team_id)).resolves.toBe(0);
  });

  test('returns 0 when the query fails', async () => {
    mockSelectFailure(new Error('Database error'));

    await expect(selectOnLeaveCount(MOCK_TEAM.team_id)).resolves.toBe(0);
  });
});

describe('selectPlayerAbsences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const DATES = ['2099-12-03', '2099-12-10'];

  test('reads the player absences on the given days', async () => {
    const absences = [{ date: '2099-12-10', reason: 'Work trip' }];
    const { mockFrom, mockWhere } = mockSelectSuccess(absences);

    await expect(selectPlayerAbsences('player-1', DATES)).resolves.toEqual(
      absences,
    );
    expect(mockFrom).toHaveBeenCalledWith(AttendanceTable);
    expect(mockWhere).toHaveBeenCalled();
  });

  test('skips the query when there are no days', async () => {
    await expect(selectPlayerAbsences('player-1', [])).resolves.toEqual([]);
    expect(db.select).not.toHaveBeenCalled();
  });

  test('returns an empty list when the query fails', async () => {
    mockSelectFailure(new Error('Database error'));

    await expect(selectPlayerAbsences('player-1', DATES)).resolves.toEqual([]);
  });
});

describe('selectAbsenceRate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('returns the absence rate of the window', async () => {
    const { mockFrom, mockInnerJoin } = mockSelectSuccess([
      { total: 20, rate: 15 },
    ]);

    await expect(
      selectAbsenceRate(MOCK_TEAM.team_id, MOCK_DATE_RANGE),
    ).resolves.toBe(15);
    expect(mockFrom).toHaveBeenCalledWith(AttendanceTable);
    expect(mockInnerJoin).toHaveBeenCalled();
  });

  test.each([[[]], [[{ total: 0, rate: null }]]])(
    'returns null when nothing was recorded (%j)',
    async (rows) => {
      mockSelectSuccess(rows);

      await expect(
        selectAbsenceRate(MOCK_TEAM.team_id, MOCK_DATE_RANGE),
      ).resolves.toBeNull();
    },
  );

  test('returns null when the query fails', async () => {
    mockSelectFailure(new Error('Database error'));

    await expect(
      selectAbsenceRate(MOCK_TEAM.team_id, MOCK_DATE_RANGE),
    ).resolves.toBeNull();
  });
});
