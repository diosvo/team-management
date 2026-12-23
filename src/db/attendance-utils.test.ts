import { PgDialect } from 'drizzle-orm/pg-core';

import { attendanceDate } from './attendance-utils';

// The real SQL builder, not the shared mock
vi.unmock('drizzle-orm');

describe('attendanceDate', () => {
  test('inlines the format, so SELECT and GROUP BY get the same expression', () => {
    const { sql, params } = new PgDialect().sqlToQuery(
      attendanceDate('YYYY-MM'),
    );

    expect(sql).toBe(`TO_CHAR("attendance"."date", 'YYYY-MM')`);
    expect(params).toEqual([]);
  });
});
