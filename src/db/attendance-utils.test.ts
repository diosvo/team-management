import { and } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { MOCK_TEAM } from '@/test/mocks/team';

import { teamAttendanceIn } from './attendance-utils';

// Compiled to real SQL: which team a row counts for is decided there.
vi.unmock('drizzle-orm');

const RANGE = { from: '2026-02-01', to: '2026-02-28' };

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
