import type {
  AbsenceReason,
  AttendanceHistoryRecord,
  MatchesRateRecord,
  OverviewStats,
  PeriodSummary,
  PlayerSessionSummary,
  PlayerStats,
  UpcomingEvent,
  UpcomingMatch,
} from '@/types/analytics';
import type { DateRange } from '@/types/common';

import { MOCK_LEAGUE } from './league';
import { MOCK_LOCATION, MOCK_LOCATION_2 } from './location';
import { MOCK_AWAY_TEAM } from './team';

/** Stands in for whatever `?from=&to=` the page was loaded with. */
export const MOCK_DATE_RANGE: DateRange = {
  from: '2026-02-01',
  to: '2026-02-28',
};

export const MOCK_ATTENDANCE_HISTORY: Array<AttendanceHistoryRecord> = [
  {
    date: 'February 15, 2026',
    short_date: 'Feb 15',
    day: 'Saturday',
    total: 6,
    on_time: 5,
    late: 1,
    absent: 0,
    attended: 6,
    present_rate: 100,
  },
  {
    date: 'February 13, 2026',
    short_date: 'Feb 13',
    day: 'Thursday',
    total: 6,
    on_time: 4,
    late: 1,
    absent: 1,
    attended: 5,
    present_rate: 83,
  },
  {
    date: 'February 11, 2026',
    short_date: 'Feb 11',
    day: 'Tuesday',
    total: 6,
    on_time: 3,
    late: 1,
    absent: 2,
    attended: 4,
    present_rate: 67,
  },
];

export const MOCK_PLAYERS_ATTENDANCE_SUMMARY: PlayerSessionSummary = {
  top_performers: [
    {
      player_name: 'John Smith',
      attended: 5,
      total_sessions: 5,
      attendance_rate: 100,
    },
    {
      player_name: 'Sarah Johnson',
      attended: 5,
      total_sessions: 5,
      attendance_rate: 100,
    },
    {
      player_name: 'Emma Brown',
      attended: 5,
      total_sessions: 5,
      attendance_rate: 100,
    },
  ],
  need_attention: [
    {
      player_name: 'Tom Wilson',
      attended: 2,
      total_sessions: 5,
      attendance_rate: 40,
    },
  ],
};

export const MOCK_ABSENCE_REASONS: Array<AbsenceReason> = [
  {
    name: 'Sick',
    count: 1,
    percentage: 20,
  },
  {
    name: 'Family Emergency',
    count: 1,
    percentage: 20,
  },
  {
    name: 'Work',
    count: 1,
    percentage: 20,
  },
  {
    name: 'Meeting ran late',
    count: 2,
    percentage: 40,
  },
];

export const MOCK_PLAYER_RECORDS_TOP_PERFORMERS: Array<PlayerStats> = [
  {
    player_name: 'Player A',
    attended: 5,
    total_sessions: 5,
    attendance_rate: 100,
  },
  {
    player_name: 'Player B',
    attended: 4,
    total_sessions: 5,
    attendance_rate: 80,
  },
];

export const MOCK_PLAYER_RECORDS_NEED_ATTENTION: Array<PlayerStats> = [
  {
    player_name: 'Player B',
    attended: 2,
    total_sessions: 5,
    attendance_rate: 40,
  },
  {
    player_name: 'Player C',
    attended: 1,
    total_sessions: 5,
    attendance_rate: 20,
  },
];

export const MOCK_PLAYER_RECORDS_MANY_TOP: Array<PlayerStats> = [
  {
    player_name: 'Player 1',
    attended: 5,
    total_sessions: 5,
    attendance_rate: 100,
  },
  {
    player_name: 'Player 2',
    attended: 5,
    total_sessions: 5,
    attendance_rate: 100,
  },
  {
    player_name: 'Player 3',
    attended: 5,
    total_sessions: 5,
    attendance_rate: 100,
  },
];

export const MOCK_PLAYER_RECORDS_MANY_NEED_ATTENTION: Array<PlayerStats> = [
  {
    player_name: 'Player 1',
    attended: 2,
    total_sessions: 5,
    attendance_rate: 40,
  },
  {
    player_name: 'Player 2',
    attended: 2,
    total_sessions: 5,
    attendance_rate: 40,
  },
  {
    player_name: 'Player 3',
    attended: 1,
    total_sessions: 5,
    attendance_rate: 20,
  },
];

/** `date` is dd/MM/yyyy, as the query returns it. */
export const createAttendanceRecord = (
  date: string,
  short_date: string,
  attended: number,
  absent: number,
): AttendanceHistoryRecord => ({
  date,
  short_date,
  day: 'Tuesday',
  total: attended + absent,
  on_time: attended,
  late: 0,
  absent,
  attended,
  present_rate: Math.round((attended / (attended + absent)) * 100),
});

export const MOCK_OVERVIEW_STATS: OverviewStats = {
  active_players: 12,
  on_leave: 1,
  achievements: 2,
  next_game: 3,
  win_rate: 75,
};

export const MOCK_PERIOD_SUMMARY: PeriodSummary = {
  absence_rate: { current: 19, previous: 22 },
  win_rate: { current: 62, previous: 55 },
};

export const MOCK_MATCHES_RATE: Array<MatchesRateRecord> = [
  { outcome: 'win', league: 9, friendly: 1 },
  { outcome: 'draw', league: 0, friendly: 2 },
  { outcome: 'lose', league: 6, friendly: 0 },
];

export const MOCK_UPCOMING_MATCH: UpcomingMatch & {
  away_team: { name: string };
} = {
  match_id: 'match-1',
  date: '2099-12-12',
  time: '16:00:00',
  location: { name: MOCK_LOCATION.name },
  league: { league_id: MOCK_LEAGUE.league_id, name: MOCK_LEAGUE.name },
  away_team: { name: MOCK_AWAY_TEAM.name },
};

export const MOCK_SESSION_EVENT: UpcomingEvent = {
  kind: 'session',
  id: 'session-1',
  type: 'training',
  date: '2099-12-03',
  time: '20:00',
  end_time: '21:30',
  title: null,
  league: null,
  location: MOCK_LOCATION.name,
  absence: null,
};

export const MOCK_FRIENDLY_EVENT: UpcomingEvent = {
  kind: 'match',
  id: 'match-1',
  type: null,
  date: '2099-12-20',
  time: '08:00',
  end_time: null,
  title: MOCK_AWAY_TEAM.name,
  league: null,
  location: MOCK_LOCATION_2.name,
  absence: null,
};
