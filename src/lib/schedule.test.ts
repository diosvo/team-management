import {
  MatchStatus,
  RepeatUnit,
  SessionStatus,
  SessionType,
} from '@/utils/enum';

import {
  type ContextMatch,
  type ContextSession,
  detectConflicts,
  EMPTY_SCHEDULE_CONTEXT,
  hasBlocking,
  type ScheduleContext,
  type ScheduleSlot,
  suggestVenues,
  templateDates,
  toMinutes,
  weekOf,
  worstSeverity,
} from './schedule';

const TEAM = 'team-1';
const OTHER_TEAM = 'team-2';
const COURT_A = 'loc-a';
const COURT_B = 'loc-b';
const COURT_C = 'loc-c';

const SLOT: ScheduleSlot = {
  session_id: 'slot',
  team_id: TEAM,
  coach_id: 'coach-1',
  location_id: COURT_A,
  date: '2026-11-02',
  start_time: '19:00:00',
  end_time: '21:00:00',
  status: SessionStatus.SCHEDULED,
  min_players: null,
};

const session = (overrides: Partial<ContextSession>): ContextSession => ({
  ...SLOT,
  session_id: 'other',
  type: SessionType.TRAINING,
  team: { name: 'Other Team' },
  ...overrides,
});

const match = (overrides: Partial<ContextMatch>): ContextMatch => ({
  match_id: 'match-1',
  date: SLOT.date,
  time: '20:00:00',
  location_id: COURT_B,
  home_team: OTHER_TEAM,
  away_team: 'team-3',
  status: MatchStatus.SCHEDULED,
  ...overrides,
});

const context = (
  overrides: Partial<ScheduleContext> = {},
): ScheduleContext => ({
  ...EMPTY_SCHEDULE_CONTEXT,
  roster_size: 12,
  ...overrides,
});

const codes = (slot: ScheduleSlot, ctx: ScheduleContext) =>
  detectConflicts(slot, ctx).map(({ code }) => code);

describe('toMinutes', () => {
  test('reads both HH:mm and HH:mm:ss', () => {
    expect(toMinutes('20:30')).toBe(1230);
    expect(toMinutes('07:05:00')).toBe(425);
  });
});

describe('detectConflicts', () => {
  test('a clean slot has no conflicts', () => {
    expect(detectConflicts(SLOT, context())).toEqual([]);
  });

  test.each([SessionStatus.COMPLETED, SessionStatus.CANCELLED])(
    'skips %s sessions',
    (status) => {
      expect(
        detectConflicts({ ...SLOT, status, location_id: null }, context()),
      ).toEqual([]);
    },
  );

  test('ignores the slot itself in the calendar', () => {
    const ctx = context({
      sessions: [session({ session_id: 'slot', team_id: TEAM })],
    });
    expect(codes(SLOT, ctx)).toEqual([]);
  });

  test('flags an overlapping session of the same team once', () => {
    const ctx = context({
      sessions: [
        session({
          team_id: TEAM,
          start_time: '20:00:00',
          end_time: '22:00:00',
        }),
      ],
    });
    expect(codes(SLOT, ctx)).toEqual(['team_overlap']);
  });

  test('allows back-to-back sessions', () => {
    const ctx = context({
      sessions: [
        session({
          team_id: TEAM,
          start_time: '21:00:00',
          end_time: '22:00:00',
        }),
      ],
    });
    expect(codes(SLOT, ctx)).toEqual([]);
  });

  test('ignores cancelled sessions and other days', () => {
    const ctx = context({
      sessions: [
        session({ team_id: TEAM, status: SessionStatus.CANCELLED }),
        session({ team_id: TEAM, date: '2026-11-03' }),
      ],
    });
    expect(codes(SLOT, ctx)).toEqual([]);
  });

  test('flags coach and venue clashes with another team', () => {
    const ctx = context({ sessions: [session({ team_id: OTHER_TEAM })] });
    const conflicts = detectConflicts(SLOT, ctx);

    expect(conflicts.map(({ code }) => code)).toEqual([
      'coach_clash',
      'venue_clash',
    ]);
    expect(conflicts[1]!.values).toEqual({
      kind: 'session',
      team: 'Other Team',
      time: '19:00-21:00',
    });
  });

  test('flags a match the team plays that day', () => {
    const ctx = context({ matches: [match({ away_team: TEAM })] });
    expect(codes(SLOT, ctx)).toEqual(['team_match']);
  });

  test('flags a match hosted at the same venue', () => {
    const ctx = context({ matches: [match({ location_id: COURT_A })] });
    expect(codes(SLOT, ctx)).toEqual(['venue_clash']);
  });

  test('assumes a match lasts two hours', () => {
    const ctx = context({
      matches: [match({ location_id: COURT_A, time: '17:00:00' })],
    });
    expect(codes(SLOT, ctx)).toEqual([]);
  });

  test('ignores cancelled matches', () => {
    const ctx = context({
      matches: [match({ location_id: COURT_A, status: MatchStatus.CANCELLED })],
    });
    expect(codes(SLOT, ctx)).toEqual([]);
  });

  test('warns about players on leave and a missing venue', () => {
    const ctx = context({
      leaves: { [SLOT.date]: [{ player_id: 'p1', name: 'An' }] },
    });
    const conflicts = detectConflicts({ ...SLOT, location_id: null }, ctx);

    expect(conflicts.map(({ code }) => code)).toEqual([
      'no_venue',
      'players_on_leave',
    ]);
    expect(conflicts[1]!.values).toEqual({ count: 1, names: 'An' });
  });

  test('warns when available players fall below the threshold', () => {
    const ctx = context({
      roster_size: 6,
      leaves: { [SLOT.date]: [{ player_id: 'p1', name: 'An' }] },
    });
    const conflicts = detectConflicts({ ...SLOT, min_players: 6 }, ctx);

    expect(conflicts.at(-1)).toMatchObject({
      code: 'below_threshold',
      values: { available: 5, needed: 6 },
    });
  });

  test('marks drafts as unpublished, sorted after blocking ones', () => {
    const ctx = context({ sessions: [session({ team_id: TEAM })] });
    expect(codes({ ...SLOT, status: SessionStatus.DRAFT }, ctx)).toEqual([
      'team_overlap',
      'unpublished',
    ]);
  });
});

describe('severity helpers', () => {
  test('worstSeverity picks the most severe', () => {
    expect(worstSeverity([])).toBeNull();
    expect(
      worstSeverity([
        { code: 'unpublished', severity: 'info' },
        { code: 'no_venue', severity: 'warning' },
      ]),
    ).toBe('warning');
  });

  test('hasBlocking', () => {
    expect(hasBlocking([{ code: 'venue_clash', severity: 'blocking' }])).toBe(
      true,
    );
    expect(hasBlocking([{ code: 'no_venue', severity: 'warning' }])).toBe(
      false,
    );
  });
});

describe('incomplete calendar data', () => {
  test('a time without minutes counts as the full hour', () => {
    expect(toMinutes('20')).toBe(1200);
    expect(toMinutes('')).toBe(0);
  });

  test('a slot without a status is checked as a draft', () => {
    const conflicts = detectConflicts(
      { ...SLOT, status: null as unknown as ScheduleSlot['status'] },
      context({ sessions: [session({})] }),
    );

    expect(conflicts.map(({ code }) => code)).toContain('team_overlap');
  });

  test('a clash with a team that is gone names no team', () => {
    const conflicts = detectConflicts(
      SLOT,
      context({ sessions: [session({ team_id: OTHER_TEAM, team: null })] }),
    );

    expect(conflicts).toEqual([
      expect.objectContaining({
        code: 'coach_clash',
        values: expect.objectContaining({ team: null }),
      }),
      expect.objectContaining({
        code: 'venue_clash',
        values: expect.objectContaining({ team: null }),
      }),
    ]);
  });

  test('a slot without a venue cannot clash over one with a match', () => {
    const conflicts = detectConflicts(
      { ...SLOT, location_id: null },
      context({ matches: [match({ location_id: COURT_A })] }),
    );

    expect(conflicts.map(({ code }) => code)).toEqual(['no_venue']);
  });

  test('a session at another venue and coach is no clash', () => {
    const conflicts = detectConflicts(
      SLOT,
      context({
        sessions: [
          session({
            team_id: OTHER_TEAM,
            coach_id: 'coach-2',
            location_id: COURT_B,
          }),
        ],
      }),
    );

    expect(conflicts).toEqual([]);
  });
});

describe('suggestVenues', () => {
  test('offers venues free in the window, never the current one', () => {
    const ctx = context({
      locations: [
        { location_id: COURT_A, name: 'A' },
        { location_id: COURT_B, name: 'B' },
        { location_id: COURT_C, name: 'C' },
      ],
      sessions: [session({ team_id: OTHER_TEAM, location_id: COURT_A })],
      matches: [match({ location_id: COURT_B })],
    });

    expect(suggestVenues(SLOT, ctx)).toEqual([
      { location_id: COURT_C, name: 'C' },
    ]);
  });

  test('ignores its own booking, cancelled ones and those without a venue', () => {
    const ctx = context({
      locations: [{ location_id: COURT_B, name: 'B' }],
      sessions: [
        session({ session_id: SLOT.session_id, location_id: COURT_B }),
        session({ status: SessionStatus.CANCELLED, location_id: COURT_B }),
        session({ location_id: null }),
        session({ date: '2026-11-03', location_id: COURT_B }),
      ],
      matches: [
        match({ status: MatchStatus.CANCELLED }),
        match({ location_id: null }),
        match({ date: '2026-11-03' }),
      ],
    });

    expect(suggestVenues(SLOT, ctx)).toEqual([
      { location_id: COURT_B, name: 'B' },
    ]);
  });
});

describe('templateDates', () => {
  // Wednesday 4 November 2026
  const FROM = new Date(2026, 10, 4);
  // Monday of that week, so by-week templates repeat from it.
  const CREATED = new Date(2026, 10, 2);

  const weekly = (days_of_week: Array<number>, repeat_every = 1) => ({
    repeat_every,
    repeat_unit: RepeatUnit.WEEK,
    days_of_week,
    created_at: CREATED,
  });
  const daily = (repeat_every: number, created_at: Date) => ({
    repeat_every,
    repeat_unit: RepeatUnit.DAY,
    days_of_week: [],
    created_at,
  });

  test('weekly: one date per week, skipping days already past', () => {
    expect(templateDates(weekly([1]), 3, FROM)).toEqual([
      '2026-11-09',
      '2026-11-16',
    ]);
    expect(templateDates(weekly([5]), 2, FROM)).toEqual([
      '2026-11-06',
      '2026-11-13',
    ]);
  });

  test('includes today', () => {
    expect(templateDates(weekly([3]), 1, FROM)).toEqual(['2026-11-04']);
  });

  test('several weekdays, in order and once each', () => {
    expect(templateDates(weekly([4, 1, 4]), 2, FROM)).toEqual([
      '2026-11-05',
      '2026-11-09',
      '2026-11-12',
    ]);
  });

  test('every 2 weeks, counted from the week it was created', () => {
    expect(
      templateDates(
        { ...weekly([7], 2), created_at: new Date(2026, 9, 26) },
        5,
        FROM,
      ),
    ).toEqual(['2026-11-15', '2026-11-29']);
  });

  test('nothing before the week it was created', () => {
    expect(
      templateDates(
        { ...weekly([5]), created_at: new Date(2026, 10, 10) },
        3,
        FROM,
      ),
    ).toEqual(['2026-11-13', '2026-11-20']);
  });

  test('daily: every day left in the window', () => {
    expect(templateDates(daily(1, CREATED), 1, FROM)).toEqual([
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
    ]);
  });

  test('every 3 days, counted from the day it was created', () => {
    expect(templateDates(daily(3, new Date(2026, 10, 1)), 1, FROM)).toEqual([
      '2026-11-04',
      '2026-11-07',
    ]);
  });

  test('daily: nothing before the day it was created', () => {
    expect(templateDates(daily(1, new Date(2026, 10, 7)), 1, FROM)).toEqual([
      '2026-11-07',
      '2026-11-08',
    ]);
  });
});

describe('week helpers', () => {
  test('weekOf returns the Monday', () => {
    expect(weekOf('2026-11-08')).toBe('2026-11-02');
    expect(weekOf('2026-11-02')).toBe('2026-11-02');
  });
});
