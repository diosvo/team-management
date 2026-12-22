import { and, desc, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { QueryBuilder } from 'drizzle-orm/pg-core';

import { toIsoDay } from '@/utils/datetime';
import { AttendanceStatus } from '@/utils/enum';

import { AttendanceTable } from '@/drizzle/schema/attendance';
import { TrainingSessionTable } from '@/drizzle/schema/training';
import { UserTable } from '@/drizzle/schema/user';
import { UserTeamTable } from '@/drizzle/schema/user-team';
import type { DateRange } from '@/types/common';

import { countWhen, withinRange } from './utils';

/** Statuses that count as showing up: late still attended. */
export const ATTENDED_STATUSES: ReadonlyArray<AttendanceStatus> = [
  AttendanceStatus.ON_TIME,
  AttendanceStatus.LATE,
];

/** Statuses that count towards the total; leave is saved as absent. */
const COUNTED_STATUSES = [...ATTENDED_STATUSES, AttendanceStatus.ABSENT];

export const isAttended = (status: AttendanceStatus) =>
  ATTENDED_STATUSES.includes(status);

/** Attended share in percent, one decimal like the SQL `calculatePercentage`. */
export const attendanceRate = (attended: number, total: number) =>
  total ? Math.round((attended / total) * 1000) / 10 : 0;

/** Counts and rate over rows, whether or not they have a session. */
export function tallyAttendance(rows: Array<{ status: AttendanceStatus }>) {
  const countOf = (value: AttendanceStatus) =>
    rows.filter(({ status }) => status === value).length;
  const total = rows.length;
  const on_time = countOf(AttendanceStatus.ON_TIME);
  const late = countOf(AttendanceStatus.LATE);

  return {
    total,
    on_time,
    late,
    absent: total - on_time - late,
    rate: attendanceRate(on_time + late, total),
  };
}

/** Ends the range today: leave filed ahead isn't an absence yet. */
export function untilToday({ from, to }: DateRange): DateRange {
  const today = toIsoDay(new Date());
  return { from, to: to < today ? to : today };
}

/**
 * `TO_CHAR` over the attendance date, _e.g._ `'YYYY-MM'` for a month key.
 * - Inlined: as a parameter, `SELECT` and `GROUP BY` wouldn't match in Postgres.
 */
export function attendanceDate(format: string) {
  return sql<string>`TO_CHAR(${AttendanceTable.date}, ${sql.raw(`'${format}'`)})`;
}

/**
 * The team a row belongs to, whatever team the player is on now.
 * - With a session: the session's team.
 * - Without one: the stint on that date; on a transfer day, the new team.
 * - Dates outside every stint: the current team.
 */
function attendanceTeam() {
  const qb = new QueryBuilder();

  const sessionTeam = qb
    .select({ team_id: TrainingSessionTable.team_id })
    .from(TrainingSessionTable)
    .where(eq(TrainingSessionTable.session_id, AttendanceTable.session_id));

  const stintTeam = qb
    .select({ team_id: UserTeamTable.team_id })
    .from(UserTeamTable)
    .where(
      and(
        eq(UserTeamTable.user_id, AttendanceTable.player_id),
        lte(UserTeamTable.join_date, AttendanceTable.date),
        or(
          isNull(UserTeamTable.leave_date),
          gte(UserTeamTable.leave_date, AttendanceTable.date),
        ),
      ),
    )
    // Newest stint first; an open one (no `leave_date`) sorts ahead
    .orderBy(desc(UserTeamTable.join_date), desc(UserTeamTable.leave_date))
    .limit(1);

  // Drizzle has no COALESCE helper
  return sql`COALESCE(${sessionTeam}, ${stintTeam}, ${UserTable.team_id})`;
}

/** Rows for the team in the range; needs a join on `UserTable`. */
export function teamAttendanceIn(team_id: string, range: DateRange) {
  return and(
    eq(attendanceTeam(), team_id),
    withinRange(AttendanceTable.date, range),
  );
}

export function totalCountSql() {
  return countWhen(inArray(AttendanceTable.status, COUNTED_STATUSES));
}

export function attendedCountSql() {
  return countWhen(inArray(AttendanceTable.status, [...ATTENDED_STATUSES]));
}
