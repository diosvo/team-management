import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  parseISO,
  startOfDay,
  startOfWeek,
} from 'date-fns';

import { toIsoDay } from '@/utils/datetime';
import { MatchStatus, RepeatUnit, SessionStatus } from '@/utils/enum';

import type {
  Location,
  Match,
  SessionTemplate,
  TrainingSession,
} from '@/drizzle/schema';

/** Matches only store a tip-off time, so a fixture is assumed to take this long. */
export const MATCH_DURATION_MINUTES = 120;

/** Generator default: "Create next 8 weeks". */
export const DEFAULT_GENERATE_WEEKS = 8;
export const MAX_GENERATE_WEEKS = 26;

/** Statuses still open to planning, so the only ones worth validating. */
const PLANNED = new Set<string>([SessionStatus.DRAFT, SessionStatus.SCHEDULED]);

export type ConflictSeverity = 'blocking' | 'warning' | 'info';

export type ConflictCode =
  | 'team_overlap'
  | 'team_match'
  | 'coach_clash'
  | 'venue_clash'
  | 'players_on_leave'
  | 'below_threshold'
  | 'no_venue'
  | 'unpublished'
  | 'duplicate';

/**
 * Values interpolated into the conflict's message. Messages live in
 * `training.conflicts.code.<code>` and are rendered by `useConflictMessage`;
 * `team: null` reads as "another team", `type` is a `SessionType`.
 */
export type ConflictValues = {
  time?: string;
  team?: string | null;
  type?: string;
  kind?: 'session' | 'match';
  count?: number;
  names?: string;
  available?: number;
  needed?: number;
};

export type Conflict = {
  code: ConflictCode;
  severity: ConflictSeverity;
  /** Inputs for the one-line "why this is conflicting" message. */
  values?: ConflictValues;
};

/** The fields of a session the rules read; a template occurrence fits too. */
export type ScheduleSlot = Pick<
  TrainingSession,
  | 'team_id'
  | 'coach_id'
  | 'location_id'
  | 'date'
  | 'start_time'
  | 'end_time'
  | 'status'
  | 'min_players'
> & { session_id?: string };

export type ContextSession = ScheduleSlot &
  Pick<TrainingSession, 'session_id' | 'type'> & {
    team: { name: string } | null;
  };

export type ContextMatch = Pick<
  Match,
  'match_id' | 'date' | 'time' | 'location_id' | 'home_team' | 'away_team'
> & { status: string };

export type Leave = { player_id: string; name: string };

/** Everything around a slot that the rules compare it against. */
export type ScheduleContext = {
  sessions: Array<ContextSession>;
  matches: Array<ContextMatch>;
  /** Leave requests keyed by ISO day. */
  leaves: Record<string, Array<Leave>>;
  /** Active players on the team. */
  roster_size: number;
  locations: Array<Pick<Location, 'location_id' | 'name'>>;
};

/** Generated sessions need half the roster, rounded up; none without players. */
export const halfSquad = (roster_size: number) =>
  roster_size > 0 ? Math.ceil(roster_size / 2) : null;

export const EMPTY_SCHEDULE_CONTEXT: ScheduleContext = {
  sessions: [],
  matches: [],
  leaves: {},
  roster_size: 0,
  locations: [],
};

/* -------------------------------------------------------------------------- */
/*                                    Time                                    */
/* -------------------------------------------------------------------------- */

/** `20:30` or `20:30:00` → minutes since midnight. */
export function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** `20:30:00` → `20:30`, how times read in the UI. */
export const shortTime = (time: string) => time.slice(0, 5);

type Window = { date: string; start: number; end: number };

const windowOf = ({ date, start_time, end_time }: ScheduleSlot): Window => ({
  date,
  start: toMinutes(start_time),
  end: toMinutes(end_time),
});

const matchWindow = ({ date, time }: ContextMatch): Window => {
  const start = toMinutes(time);
  return { date, start, end: start + MATCH_DURATION_MINUTES };
};

// Back-to-back slots (one ends at 20:00, the next starts at 20:00) are fine.
const overlaps = (a: Window, b: Window) =>
  a.date === b.date && a.start < b.end && b.start < a.end;

const range = (slot: { start_time: string; end_time: string }) =>
  `${shortTime(slot.start_time)}-${shortTime(slot.end_time)}`;

/* -------------------------------------------------------------------------- */
/*                                  Conflicts                                 */
/* -------------------------------------------------------------------------- */

export const SEVERITY_RANK: Record<ConflictSeverity, number> = {
  blocking: 0,
  warning: 1,
  info: 2,
};

/**
 * Validates one slot against the calendar around it. Only planned slots
 * (draft or scheduled) are checked: a completed or cancelled session has
 * nothing left to fix.
 */
export function detectConflicts(
  slot: ScheduleSlot,
  context: ScheduleContext,
): Array<Conflict> {
  if (!PLANNED.has(slot.status ?? SessionStatus.DRAFT)) return [];

  const conflicts: Array<Conflict> = [];
  const own = windowOf(slot);

  const others = context.sessions.filter(
    (other) =>
      other.session_id !== slot.session_id &&
      other.status !== SessionStatus.CANCELLED &&
      overlaps(own, windowOf(other)),
  );

  for (const other of others) {
    const when = range(other);

    if (other.team_id === slot.team_id) {
      conflicts.push({
        code: 'team_overlap',
        severity: 'blocking',
        values: { type: other.type, time: when },
      });
      // Same team implies same coach and roster; the venue check below
      // would only repeat the same clash.
      continue;
    }

    if (slot.coach_id && other.coach_id === slot.coach_id) {
      conflicts.push({
        code: 'coach_clash',
        severity: 'blocking',
        values: { team: other.team?.name ?? null, time: when },
      });
    }

    if (slot.location_id && other.location_id === slot.location_id) {
      conflicts.push({
        code: 'venue_clash',
        severity: 'blocking',
        values: { kind: 'session', team: other.team?.name ?? null, time: when },
      });
    }
  }

  for (const match of context.matches) {
    if (match.status === MatchStatus.CANCELLED) continue;
    if (!overlaps(own, matchWindow(match))) continue;

    const plays =
      match.home_team === slot.team_id || match.away_team === slot.team_id;
    const when = shortTime(match.time);

    if (plays) {
      conflicts.push({
        code: 'team_match',
        severity: 'blocking',
        values: { time: when },
      });
    } else if (slot.location_id && match.location_id === slot.location_id) {
      conflicts.push({
        code: 'venue_clash',
        severity: 'blocking',
        values: { kind: 'match', time: when },
      });
    }
  }

  if (!slot.location_id) {
    conflicts.push({
      code: 'no_venue',
      severity: 'warning',
    });
  }

  const leaves = context.leaves[slot.date] ?? [];
  if (leaves.length > 0) {
    const names = leaves.map(({ name }) => name).join(', ');
    conflicts.push({
      code: 'players_on_leave',
      severity: 'warning',
      values: { count: leaves.length, names },
    });
  }

  if (slot.min_players) {
    const available = Math.max(context.roster_size - leaves.length, 0);
    if (available < slot.min_players) {
      conflicts.push({
        code: 'below_threshold',
        severity: 'warning',
        values: { available, needed: slot.min_players },
      });
    }
  }

  if (slot.status === SessionStatus.DRAFT) {
    conflicts.push({
      code: 'unpublished',
      severity: 'info',
    });
  }

  return conflicts.sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity],
  );
}

/** Highest severity in a list, or `null` when there is nothing to report. */
export function worstSeverity(
  conflicts: Array<Conflict>,
): ConflictSeverity | null {
  if (conflicts.length === 0) return null;
  return conflicts.reduce<ConflictSeverity>(
    (worst, { severity }) =>
      SEVERITY_RANK[severity] < SEVERITY_RANK[worst] ? severity : worst,
    'info',
  );
}

export const hasBlocking = (conflicts: Array<Conflict>) =>
  conflicts.some(({ severity }) => severity === 'blocking');

/**
 * "Auto-fill" for a venue clash: locations with nothing else booked in the
 * slot's window, so staff can swap in one click.
 */
export function suggestVenues(
  slot: ScheduleSlot,
  context: ScheduleContext,
): ScheduleContext['locations'] {
  const own = windowOf(slot);
  const busy = new Set<string>();

  for (const other of context.sessions) {
    if (other.session_id === slot.session_id) continue;
    if (other.status === SessionStatus.CANCELLED || !other.location_id) {
      continue;
    }
    if (overlaps(own, windowOf(other))) busy.add(other.location_id);
  }
  for (const match of context.matches) {
    if (match.status === MatchStatus.CANCELLED || !match.location_id) continue;
    if (overlaps(own, matchWindow(match))) busy.add(match.location_id);
  }

  return context.locations.filter(
    ({ location_id }) =>
      location_id !== slot.location_id && !busy.has(location_id),
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Templates                                 */
/* -------------------------------------------------------------------------- */

type TemplateRule = Pick<
  SessionTemplate,
  'repeat_every' | 'repeat_unit' | 'days_of_week' | 'created_at'
>;

/** Whole periods from the anchor; negative before it, which never repeats. */
const isRepeatOf = (periods: number, every: number) =>
  periods >= 0 && periods % every === 0;

/**
 * Dates a template lands on within `weeks` weeks, starting with the week of
 * `from`. Days already behind `from` are skipped, so "next 8 weeks" never
 * plans into the past.
 * - By day: every `repeat_every` days, counted from the day it was created.
 * - By week: each picked weekday, every `repeat_every` weeks counted from the
 *   week it was created, so the rhythm holds whenever it is generated.
 */
export function templateDates(
  { repeat_every, repeat_unit, days_of_week, created_at }: TemplateRule,
  weeks: number,
  from: Date = new Date(),
): Array<string> {
  const today = startOfDay(from);
  const monday = startOfWeek(from, { weekStartsOn: 1 });
  const end = addWeeks(monday, weeks);
  const dates: Array<string> = [];

  if (repeat_unit === RepeatUnit.DAY) {
    for (let day = today; day < end; day = addDays(day, 1)) {
      if (isRepeatOf(differenceInCalendarDays(day, created_at), repeat_every)) {
        dates.push(toIsoDay(day));
      }
    }
    return dates;
  }

  const weekdays = [...new Set(days_of_week)].sort((a, b) => a - b);
  for (let week = monday; week < end; week = addWeeks(week, 1)) {
    const periods = differenceInCalendarWeeks(week, created_at, {
      weekStartsOn: 1,
    });
    if (!isRepeatOf(periods, repeat_every)) continue;

    for (const weekday of weekdays) {
      const day = addDays(week, weekday - 1);
      if (day >= today) dates.push(toIsoDay(day));
    }
  }

  return dates;
}

/** Monday of the ISO week a day falls in. */
export const weekOf = (isoDay: string) =>
  toIsoDay(startOfWeek(parseISO(isoDay), { weekStartsOn: 1 }));
