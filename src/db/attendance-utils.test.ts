import { and } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { AttendanceStatus } from '@/utils/enum';

import { MOCK_TEAM } from '@/test/mocks/team';

import {
  attendanceDate,
  attendanceRate,
  tallyAttendance,
  teamAttendanceIn,
  untilToday,
} from './attendance-utils';

// Compiled to real SQL: which team a row counts for is decided there.
vi.unmock('drizzle-orm');

const RANGE = { from: '2026-02-01', to: '2026-02-28' };

describe('teamAttendanceIn', () => {
  const { sql, params } = new PgDialect().sqlToQuery(
    and(teamAttendanceIn(MOCK_TEAM.team_id, RANGE))!,
  );

  test('takes the team from the session, then the stint, then the user', () => {
    const session = sql.indexOf('from "training_session"');
    const stint = sql.indexOf('from "user_team"');
    const current = sql.indexOf('"user"."team_id"');

    expect(session).toBeGreaterThan(-1);
    expect(stint).toBeGreaterThan(session);
    expect(current).toBeGreaterThan(stint);
  });

  test('picks the newest stint covering the date, so a transfer day counts for the new team', () => {
    expect(sql).toContain(
      '"user_team"."join_date" <= "attendance"."date" and ("user_team"."leave_date" is null or "user_team"."leave_date" >= "attendance"."date")) order by "user_team"."join_date" desc, "user_team"."leave_date" desc limit',
    );
  });

  test('keeps to the team and the range', () => {
    expect(params).toEqual([1, MOCK_TEAM.team_id, RANGE.from, RANGE.to]);
  });
});

describe('attendanceDate', () => {
  test('inlines the format, so it can be selected and grouped by', () => {
    const { sql, params } = new PgDialect().sqlToQuery(
      attendanceDate('YYYY-MM'),
    );

    expect(sql).toBe(`TO_CHAR("attendance"."date", 'YYYY-MM')`);
    expect(params).toEqual([]);
  });
});

describe('attendanceRate', () => {
  test('rounds to one decimal, and is zero without records', () => {
    expect(attendanceRate(2, 3)).toBe(66.7);
    expect(attendanceRate(0, 0)).toBe(0);
  });
});

describe('tallyAttendance', () => {
  test('counts leave like any other absence', () => {
    const leave = { session_id: null, status: AttendanceStatus.ABSENT };
    const rows = [
      { session_id: 's-1', status: AttendanceStatus.ON_TIME },
      { session_id: 's-2', status: AttendanceStatus.LATE },
      { session_id: 's-3', status: AttendanceStatus.ABSENT },
      leave,
    ];

    expect(tallyAttendance(rows)).toEqual({
      total: 4,
      on_time: 1,
      late: 1,
      absent: 2,
      rate: 50,
    });
  });
});

describe('untilToday', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-02-10T12:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('cuts a range that runs past today', () => {
    expect(untilToday(RANGE)).toEqual({ from: RANGE.from, to: '2026-02-10' });
  });

  test('keeps a range that already ended', () => {
    const past = { from: '2026-01-01', to: '2026-01-31' };
    expect(untilToday(past)).toEqual(past);
  });
});
