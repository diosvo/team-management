import { and } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { MOCK_DATE_RANGE } from '@/test/mocks/analytics';
import { MOCK_TEAM } from '@/test/mocks/team';

import {
  attendanceDate,
  teamAttendanceIn,
  teamAttendanceToDate,
} from './attendance-utils';

// The real SQL builder, not the shared mock
vi.unmock('drizzle-orm');

const RANGE = { from: '2026-02-01', to: '2026-02-28' };

describe('attendanceDate', () => {
  test('inlines the format, so SELECT and GROUP BY get the same expression', () => {
    const { sql, params } = new PgDialect().sqlToQuery(
      attendanceDate('YYYY-MM'),
    );

    expect(sql).toBe(`TO_CHAR("attendance"."date", 'YYYY-MM')`);
    expect(params).toEqual([]);
  });
});

describe('teamAttendanceIn', () => {
  const { sql, params } = new PgDialect().sqlToQuery(
    and(teamAttendanceIn(MOCK_TEAM.team_id, RANGE))!,
  );
  const query = sql.replace(/\s+/g, ' ');

  test('takes the team from the session, then the stint, then the user', () => {
    const session = query.indexOf(
      '(SELECT "training_session"."team_id" FROM "training_session" WHERE "training_session"."session_id" = "attendance"."session_id")',
    );
    const stint = query.indexOf('(SELECT "user_team"."team_id"');
    const current = query.indexOf('"user"."team_id"');

    expect(session).toBeGreaterThan(-1);
    expect(stint).toBeGreaterThan(session);
    expect(current).toBeGreaterThan(stint);
  });

  test('picks the newest stint covering the date, so a transfer day counts for the new team', () => {
    expect(query).toContain(
      '"attendance"."date" >= "user_team"."join_date" AND ("user_team"."leave_date" IS NULL OR "attendance"."date" <= "user_team"."leave_date") ORDER BY "user_team"."join_date" DESC',
    );
  });

  test('keeps to the team and the range', () => {
    expect(params).toEqual([MOCK_TEAM.team_id, RANGE.from, RANGE.to]);
  });
});

describe('teamAttendanceToDate', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('stops at today, leaving out leave filed for later', () => {
    vi.useFakeTimers({ now: new Date('2026-06-15T09:00:00') });

    const { sql, params } = new PgDialect().sqlToQuery(
      teamAttendanceToDate(MOCK_TEAM.team_id, MOCK_DATE_RANGE)!,
    );

    expect(sql).toMatch(/"attendance"\."date" <= \$\d+\)$/);
    expect(params).toEqual([
      MOCK_TEAM.team_id,
      MOCK_DATE_RANGE.from,
      MOCK_DATE_RANGE.to,
      '2026-06-15',
    ]);
  });
});
