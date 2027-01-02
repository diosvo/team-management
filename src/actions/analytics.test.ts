import { addDays } from 'date-fns';

import { thisYear, toIsoDay } from '@/utils/datetime';
import { MatchResult } from '@/utils/enum';

import {
  selectAbsenceRate,
  selectMostCommonAbsenceReasons,
  selectOnLeaveCount,
  selectPlayerAbsences,
  selectPlayersAttendanceSummary,
  selectTeamAttendanceHistory,
  selectUpcomingMatches,
  selectUpcomingSessions,
} from '@/db/analytics';
import { selectMatches } from '@/db/match';
import {
  MOCK_ABSENCE_REASONS,
  MOCK_ATTENDANCE_HISTORY,
  MOCK_DATE_RANGE,
  MOCK_PLAYERS_ATTENDANCE_SUMMARY,
  MOCK_UPCOMING_MATCH,
} from '@/test/mocks/analytics';
import { mockWithAuth, mockWithResource } from '@/test/mocks/auth';
import { MOCK_LEAGUE } from '@/test/mocks/league';
import { MOCK_LOCATION } from '@/test/mocks/location';
import { MOCK_MATCH } from '@/test/mocks/match';
import { MOCK_AWAY_TEAM, MOCK_TEAM } from '@/test/mocks/team';
import { MOCK_USER } from '@/test/mocks/user';

import { getAchievements } from './achievement';
import {
  getAttendanceHistory,
  getAttendanceSummary,
  getComingUp,
  getMatchesRate,
  getMostAbsenceReasons,
  getOverviewStats,
  getPeriodSummary,
  getUpcomingMatches as getUpcomingMatchesAction,
} from './analytics';
import { getActivePlayers } from './user';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/analytics', () => ({
  selectTeamAttendanceHistory: vi.fn(),
  selectPlayersAttendanceSummary: vi.fn(),
  selectMostCommonAbsenceReasons: vi.fn(),
  selectUpcomingMatches: vi.fn(),
  selectUpcomingSessions: vi.fn(),
  selectOnLeaveCount: vi.fn(),
  selectPlayerAbsences: vi.fn(),
  selectAbsenceRate: vi.fn(),
}));

vi.mock('@/db/match', () => ({ selectMatches: vi.fn() }));
vi.mock('./achievement', () => ({ getAchievements: vi.fn() }));
vi.mock('./user', () => ({ getActivePlayers: vi.fn() }));

/** The query both the period summary and the matches-rate chart run. */
const gameMatchesQuery = ({ from, to }: { from: string; to: string }) => ({
  team_id: MOCK_TEAM.team_id,
  game_type: ['true'],
  from,
  to,
  match_type: [],
  status: [],
  page: 1,
  q: '',
});

type GameMatch = Awaited<ReturnType<typeof selectMatches>>['data'][number];

const matchesResponse = (
  data: Array<Partial<GameMatch>>,
  avg_win_rate = 0,
  played_matches = data.length,
) =>
  ({
    data: data.map((match) => ({ ...MOCK_MATCH, ...match })),
    stats: { avg_win_rate, played_matches },
  }) as unknown as Awaited<ReturnType<typeof selectMatches>>;

describe('Analytics Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getAttendanceHistory', () => {
    test('calls getTeamAttendanceHistory with team_id and the date range', async () => {
      vi.mocked(selectTeamAttendanceHistory).mockResolvedValue(
        MOCK_ATTENDANCE_HISTORY,
      );

      const result = await getAttendanceHistory(MOCK_DATE_RANGE);

      expect(selectTeamAttendanceHistory).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        MOCK_DATE_RANGE,
      );
      expect(result).toEqual(MOCK_ATTENDANCE_HISTORY);
    });

    test('returns empty array when no attendance history exists', async () => {
      vi.mocked(selectTeamAttendanceHistory).mockResolvedValue([]);

      const result = await getAttendanceHistory(MOCK_DATE_RANGE);

      expect(result).toEqual([]);
    });

    test('propagates errors from getTeamAttendanceHistory', async () => {
      const message = 'Database error';
      const error = new Error(message);
      vi.mocked(selectTeamAttendanceHistory).mockRejectedValue(error);

      await expect(getAttendanceHistory(MOCK_DATE_RANGE)).rejects.toThrow(
        message,
      );
    });
  });

  describe('getAttendanceSummary', () => {
    test('calls getPlayersAttendanceSummary with team_id and the date range', async () => {
      vi.mocked(selectPlayersAttendanceSummary).mockResolvedValue(
        MOCK_PLAYERS_ATTENDANCE_SUMMARY,
      );

      const result = await getAttendanceSummary(MOCK_DATE_RANGE);

      expect(selectPlayersAttendanceSummary).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        MOCK_DATE_RANGE,
      );
      expect(result).toEqual(MOCK_PLAYERS_ATTENDANCE_SUMMARY);
    });

    test('returns summary with top performers and need attention lists', async () => {
      vi.mocked(selectPlayersAttendanceSummary).mockResolvedValue(
        MOCK_PLAYERS_ATTENDANCE_SUMMARY,
      );

      const result = await getAttendanceSummary(MOCK_DATE_RANGE);

      expect(result).toEqual(MOCK_PLAYERS_ATTENDANCE_SUMMARY);
      expect(result.top_performers).toHaveLength(3);
      expect(result.need_attention).toHaveLength(1);
    });

    test('returns empty lists when no attendance data exists', async () => {
      const emptyResponse = {
        top_performers: [],
        need_attention: [],
      };
      vi.mocked(selectPlayersAttendanceSummary).mockResolvedValue(
        emptyResponse,
      );

      const result = await getAttendanceSummary(MOCK_DATE_RANGE);

      expect(result).toEqual(emptyResponse);
      expect(result.top_performers).toEqual([]);
      expect(result.need_attention).toEqual([]);
    });

    test('propagates errors from getPlayersAttendanceSummary', async () => {
      const message = 'Database connection failed';
      const error = new Error(message);
      vi.mocked(selectPlayersAttendanceSummary).mockRejectedValue(error);

      await expect(getAttendanceSummary(MOCK_DATE_RANGE)).rejects.toThrow(
        message,
      );
    });
  });

  describe('getMostAbsenceReasons', () => {
    test('calls getMostCommonAbsenceReasons with team_id and the date range', async () => {
      vi.mocked(selectMostCommonAbsenceReasons).mockResolvedValue(
        MOCK_ABSENCE_REASONS,
      );

      const result = await getMostAbsenceReasons(MOCK_DATE_RANGE);

      expect(selectMostCommonAbsenceReasons).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        MOCK_DATE_RANGE,
      );
      expect(result).toEqual(MOCK_ABSENCE_REASONS);
    });

    test('returns empty array when no absence reasons exist', async () => {
      vi.mocked(selectMostCommonAbsenceReasons).mockResolvedValue([]);

      const result = await getMostAbsenceReasons(MOCK_DATE_RANGE);

      expect(result).toEqual([]);
    });

    test('propagates errors from getMostCommonAbsenceReasons', async () => {
      const message = 'Query timeout';
      const error = new Error(message);
      vi.mocked(selectMostCommonAbsenceReasons).mockRejectedValue(error);

      await expect(getMostAbsenceReasons(MOCK_DATE_RANGE)).rejects.toThrow(
        message,
      );
    });
  });

  describe('getMatchesRate', () => {
    test('queries 5x5 matches in the selected window', async () => {
      vi.mocked(selectMatches).mockResolvedValue(matchesResponse([]));

      await getMatchesRate(MOCK_DATE_RANGE);

      expect(selectMatches).toHaveBeenCalledWith(
        gameMatchesQuery(MOCK_DATE_RANGE),
      );
    });

    test('tallies each outcome by league and friendly', async () => {
      vi.mocked(selectMatches).mockResolvedValue(
        matchesResponse([
          { result: MatchResult.WIN, league_id: 'league-1' },
          { result: MatchResult.WIN, league_id: null },
          { result: MatchResult.WIN, league_id: null },
          { result: MatchResult.DRAW, league_id: 'league-1' },
          { result: MatchResult.LOSS, league_id: null },
        ]),
      );

      await expect(getMatchesRate(MOCK_DATE_RANGE)).resolves.toEqual([
        { outcome: 'win', league: 1, friendly: 2 },
        { outcome: 'draw', league: 1, friendly: 0 },
        { outcome: 'lose', league: 0, friendly: 1 },
      ]);
    });

    test('leaves out matches that have not been played', async () => {
      vi.mocked(selectMatches).mockResolvedValue(
        matchesResponse([
          { result: MatchResult.WIN, league_id: null },
          // Scheduled and cancelled fixtures carry no result.
          { result: null, league_id: 'league-1' },
          { result: null, league_id: null },
        ]),
      );

      await expect(getMatchesRate(MOCK_DATE_RANGE)).resolves.toEqual([
        { outcome: 'win', league: 0, friendly: 1 },
        { outcome: 'draw', league: 0, friendly: 0 },
        { outcome: 'lose', league: 0, friendly: 0 },
      ]);
    });
  });

  describe('getOverviewStats', () => {
    test('counts players, achievements and reads the win rate year-to-date', async () => {
      vi.mocked(getActivePlayers).mockResolvedValue([{}, {}, {}] as never);
      vi.mocked(selectOnLeaveCount).mockResolvedValue(1);
      vi.mocked(getAchievements).mockResolvedValue([{}] as never);
      vi.mocked(selectUpcomingMatches).mockResolvedValue([]);
      vi.mocked(selectMatches).mockResolvedValue(matchesResponse([], 75));

      await expect(getOverviewStats()).resolves.toEqual({
        active_players: 3,
        on_leave: 1,
        achievements: 1,
        next_game: null,
        win_rate: 75,
      });
      expect(selectOnLeaveCount).toHaveBeenCalledWith(MOCK_TEAM.team_id);
      expect(selectMatches).toHaveBeenCalledWith(gameMatchesQuery(thisYear()));
    });

    test('counts the days until the next game', async () => {
      vi.mocked(getActivePlayers).mockResolvedValue([]);
      vi.mocked(selectOnLeaveCount).mockResolvedValue(0);
      vi.mocked(getAchievements).mockResolvedValue([]);
      vi.mocked(selectUpcomingMatches).mockResolvedValue([
        { ...MOCK_MATCH, date: toIsoDay(addDays(new Date(), 4)) },
      ] as never);
      vi.mocked(selectMatches).mockResolvedValue(matchesResponse([], 0));

      const { next_game } = await getOverviewStats();

      expect(next_game).toBe(4);
    });
  });

  describe('getPeriodSummary', () => {
    test('compares the window with the same-length window before it', async () => {
      vi.mocked(selectAbsenceRate)
        .mockResolvedValueOnce(19)
        .mockResolvedValueOnce(22);
      vi.mocked(selectMatches)
        .mockResolvedValueOnce(matchesResponse([], 62, 8))
        .mockResolvedValueOnce(matchesResponse([], 55, 9));

      const range = { from: '2026-12-01', to: '2026-12-31' };
      const previous = { from: '2026-10-31', to: '2026-11-30' };

      await expect(getPeriodSummary(range)).resolves.toEqual({
        absence_rate: { current: 19, previous: 22 },
        win_rate: { current: 62, previous: 55 },
      });
      expect(selectAbsenceRate).toHaveBeenCalledWith(MOCK_TEAM.team_id, range);
      expect(selectAbsenceRate).toHaveBeenCalledWith(
        MOCK_TEAM.team_id,
        previous,
      );
      expect(selectMatches).toHaveBeenCalledWith(gameMatchesQuery(range));
      expect(selectMatches).toHaveBeenCalledWith(gameMatchesQuery(previous));
    });

    test('reports no win rate when no match was played', async () => {
      vi.mocked(selectAbsenceRate).mockResolvedValue(null);
      vi.mocked(selectMatches).mockResolvedValue(matchesResponse([], 0, 0));

      await expect(
        getPeriodSummary({ from: '2025-01-01', to: '2025-12-31' }),
      ).resolves.toEqual({
        absence_rate: { current: null, previous: null },
        win_rate: { current: null, previous: null },
      });
    });
  });

  describe('getUpcomingMatches', () => {
    test('fetches upcoming matches scoped to the team', async () => {
      vi.mocked(selectUpcomingMatches).mockResolvedValue([MOCK_MATCH] as never);

      await expect(getUpcomingMatchesAction()).resolves.toEqual([MOCK_MATCH]);
      expect(selectUpcomingMatches).toHaveBeenCalledWith(MOCK_TEAM.team_id);
    });
  });

  describe('getComingUp', () => {
    const session = (session_id: string, date: string) => ({
      session_id,
      type: 'training' as const,
      date,
      start_time: '20:00',
      end_time: '21:30',
      location: { name: MOCK_LOCATION.name },
    });

    test('merges sessions and matches in date order with the player absences', async () => {
      vi.mocked(selectUpcomingSessions).mockResolvedValue([
        session('s1', '2099-12-03'),
        session('s2', '2099-12-10'),
        { ...session('s3', '2099-12-15'), location: null },
      ]);
      vi.mocked(selectUpcomingMatches).mockResolvedValue([
        {
          ...MOCK_UPCOMING_MATCH,
          match_id: 'm1',
          date: '2099-12-03',
          location: null,
          league: null,
        },
        {
          ...MOCK_UPCOMING_MATCH,
          match_id: 'm2',
          date: '2099-12-20',
          away_team: null as never,
        },
      ]);
      vi.mocked(selectPlayerAbsences).mockResolvedValue([
        { date: '2099-12-10', reason: 'Work trip' },
        { date: '2099-12-15', reason: null },
      ]);

      const events = await getComingUp();

      expect(selectPlayerAbsences).toHaveBeenCalledWith(MOCK_USER.id, [
        '2099-12-03',
        '2099-12-10',
        '2099-12-15',
      ]);
      expect(events.map(({ id }) => id)).toEqual([
        'm1',
        's1',
        's2',
        's3',
        'm2',
      ]);
      expect(events[0]).toMatchObject({
        kind: 'match',
        title: MOCK_AWAY_TEAM.name,
        league: null,
        location: null,
        absence: null,
      });
      expect(events[1]).toMatchObject({
        kind: 'session',
        type: 'training',
        end_time: '21:30',
        location: MOCK_LOCATION.name,
        absence: null,
      });
      expect(events[2]?.absence).toEqual({ reason: 'Work trip' });
      expect(events[3]).toMatchObject({
        location: null,
        absence: { reason: null },
      });
      expect(events[4]).toMatchObject({
        title: null,
        league: MOCK_LEAGUE.name,
        location: MOCK_LOCATION.name,
      });
    });

    test('keeps at most five events', async () => {
      vi.mocked(selectUpcomingSessions).mockResolvedValue(
        ['01', '02', '03', '04', '05', '06'].map((day) =>
          session(`s${day}`, `2099-12-${day}`),
        ),
      );
      vi.mocked(selectUpcomingMatches).mockResolvedValue([]);
      vi.mocked(selectPlayerAbsences).mockResolvedValue([]);

      await expect(getComingUp()).resolves.toHaveLength(5);
    });
  });
});
