import type { SessionType } from '@/utils/enum';

export interface AnalyticsStats {
  total_sessions: number;
  avg_attendance: number;
  avg_recovery_days: number;
}

export interface PlayerStats {
  player_name: string;
  attended: number;
  total_sessions: number;
  attendance_rate: number;
}

export interface PlayerSessionSummary {
  top_performers: Array<PlayerStats>;
  need_attention: Array<PlayerStats>;
}

export interface AbsenceReason {
  name: string;
  count: number;
  percentage: number;
}

export interface AttendanceHistoryRecord {
  date: string;
  short_date: string;
  day: string;
  total: number;
  on_time: number;
  late: number;
  absent: number;
  attended: number;
  present_rate: number;
}

export interface MatchesRateRecord {
  outcome: string;
  friendly: number;
  league: number;
}

export interface PeriodRate {
  current: number | null;
  previous: number | null; // same-length window before it
}

export interface PeriodSummary {
  absence_rate: PeriodRate;
  win_rate: PeriodRate;
}

export interface UpcomingEvent {
  kind: 'session' | 'match';
  id: string;
  type: SessionType | null; // `null` for a match
  date: string;
  time: string;
  end_time: string | null;
  title: string | null; // opponent of a match
  league: string | null; // `null` for a friendly or a session
  location: string | null;
  absence: { reason: string | null } | null; // the signed-in player's
}

export interface OverviewStats {
  active_players: number;
  on_leave: number; // temporarily absent players
  achievements: number;
  next_game: number | null; // days left, `null` if none
  win_rate: number;
}

export interface UpcomingMatch {
  match_id: string;
  date: string;
  time: string;
  location: { name: string } | null;
  league: { league_id: string; name: string } | null;
  away_team: { name: string } | null;
}
