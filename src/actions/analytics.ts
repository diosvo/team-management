'use server';

import { cache } from 'react';
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';
import { sortBy } from 'es-toolkit';

import { COMING_UP_LIMIT } from '@/utils/constants';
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
import type {
  MatchesRateRecord,
  OverviewStats,
  PeriodSummary,
  UpcomingEvent,
  UpcomingMatch,
} from '@/types/analytics';
import type { DateRange } from '@/types/common';

import { getAchievements } from './achievement';
import { withAuth } from './auth';
import { getActivePlayers } from './user';

const OUTCOMES = [
  { outcome: 'win', result: MatchResult.WIN },
  { outcome: 'draw', result: MatchResult.DRAW },
  { outcome: 'lose', result: MatchResult.LOSS },
] as const;

/** Factory function that creates analytics actions with interval parameter */
function createAnalyticsAction<T>(
  fetcher: (team_id: string, range: DateRange) => Promise<T>,
) {
  return withAuth(async ({ team_id }, range: DateRange) =>
    fetcher(team_id, range),
  );
}

/** Cached per request: period summary and matches rate share one result. */
const fetchGameMatches = cache((team_id: string, from: string, to: string) =>
  selectMatches({
    team_id,
    game_type: ['true'],
    from,
    to,
    match_type: [],
    // Unfiltered: `getMatches` already scopes the stats to played matches
    status: [],
    // TODO: it could be optional in the API, but the current implementation requires it
    page: 1,
    q: '',
  }),
);

/** Same-length window ending the day before `from`. */
function previousRange({ from, to }: DateRange): DateRange {
  const start = parseISO(from);
  const days = differenceInCalendarDays(parseISO(to), start) + 1;

  return {
    from: toIsoDay(addDays(start, -days)),
    to: toIsoDay(addDays(start, -1)),
  };
}

export const getOverviewStats = withAuth(
  async ({ team_id }): Promise<OverviewStats> => {
    // Win rate is year-to-date, whatever the filter
    const { from, to } = thisYear();

    const [active_players, on_leave, achievements, upcoming_matches, matches] =
      await Promise.all([
        getActivePlayers(),
        selectOnLeaveCount(team_id),
        getAchievements(),
        selectUpcomingMatches(team_id),
        fetchGameMatches(team_id, from, to),
      ]);

    const next_game = upcoming_matches[0]?.date;

    return {
      active_players: active_players.length,
      on_leave,
      achievements: achievements.length,
      next_game: next_game
        ? differenceInCalendarDays(parseISO(next_game), new Date())
        : null,
      win_rate: matches.stats.avg_win_rate,
    };
  },
);

export const getPeriodSummary = createAnalyticsAction(
  async (team_id, range): Promise<PeriodSummary> => {
    const previous = previousRange(range);

    const [absence, previousAbsence, matches, previousMatches] =
      await Promise.all([
        selectAbsenceRate(team_id, range),
        selectAbsenceRate(team_id, previous),
        fetchGameMatches(team_id, range.from, range.to),
        fetchGameMatches(team_id, previous.from, previous.to),
      ]);

    // `null` without a played match, not 0%
    const winRate = ({ stats }: typeof matches) =>
      stats.played_matches > 0 ? stats.avg_win_rate : null;

    return {
      absence_rate: { current: absence, previous: previousAbsence },
      win_rate: {
        current: winRate(matches),
        previous: winRate(previousMatches),
      },
    };
  },
);

export const getMatchesRate = createAnalyticsAction(
  async (team_id, { from, to }): Promise<Array<MatchesRateRecord>> => {
    const { data } = await fetchGameMatches(team_id, from, to);

    return OUTCOMES.map(({ outcome, result }) => {
      const matches = data.filter((match) => match.result === result);
      const league = matches.filter(({ league_id }) => league_id).length;

      return { outcome, league, friendly: matches.length - league };
    });
  },
);

export const getUpcomingMatches = withAuth(({ team_id }) =>
  selectUpcomingMatches(team_id),
);

type UpcomingSession = Awaited<
  ReturnType<typeof selectUpcomingSessions>
>[number];

const toSessionEvent = (session: UpcomingSession): UpcomingEvent => ({
  kind: 'session',
  id: session.session_id,
  type: session.type,
  date: session.date,
  time: session.start_time,
  end_time: session.end_time,
  title: null,
  league: null,
  location: session.location?.name ?? null,
  absence: null,
});

const toMatchEvent = (match: UpcomingMatch): UpcomingEvent => ({
  kind: 'match',
  id: match.match_id,
  type: null,
  date: match.date,
  time: match.time,
  end_time: null,
  title: match.away_team?.name ?? null,
  league: match.league?.name ?? null,
  location: match.location?.name ?? null,
  absence: null,
});

/** Sessions and matches by date, with the player's own absences. */
export const getComingUp = withAuth(
  async ({ id, team_id }): Promise<Array<UpcomingEvent>> => {
    const [sessions, matches] = await Promise.all([
      selectUpcomingSessions(team_id),
      selectUpcomingMatches(team_id),
    ]);

    const absences = await selectPlayerAbsences(id, [
      ...new Set(sessions.map(({ date }) => date)),
    ]);
    const absenceOn = new Map(
      absences.map(({ date, reason }) => [date, { reason }]),
    );

    const events = [
      ...sessions.map((session) => ({
        ...toSessionEvent(session),
        absence: absenceOn.get(session.date) ?? null,
      })),
      ...matches.map(toMatchEvent),
    ];

    return sortBy(events, ['date', 'time']).slice(0, COMING_UP_LIMIT);
  },
);

export const getAttendanceHistory = createAnalyticsAction(
  selectTeamAttendanceHistory,
);

export const getAttendanceSummary = createAnalyticsAction(
  selectPlayersAttendanceSummary,
);

export const getMostAbsenceReasons = createAnalyticsAction(
  selectMostCommonAbsenceReasons,
);
