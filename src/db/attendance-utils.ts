import { and, eq, inArray, lte, sql } from 'drizzle-orm';

import type { LOCALE_DATE_FORMAT } from '@/utils/constants';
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

/** Statuses that count towards the total; leave doesn't. */
const COUNTED_STATUSES = [...ATTENDED_STATUSES, AttendanceStatus.ABSENT];

export const isAttended = (status: AttendanceStatus) =>
  ATTENDED_STATUSES.includes(status);

type AttendanceDateFormat =
  typeof LOCALE_DATE_FORMAT | 'YYYY-MM' | 'Mon DD' | 'FMDay';

/**
 * `TO_CHAR` over the attendance date, _e.g._ `'YYYY-MM'` for a month key.
 * - Inlines the format: Postgres rejects `GROUP BY` on a parameterized one.
 */
export function attendanceDate(format: AttendanceDateFormat) {
  return sql<string>`TO_CHAR(${AttendanceTable.date}, ${sql.raw(`'${format}'`)})`;
}

/**
 * The team a row belongs to, whatever team the player is on now.
 * - With a session: the session's team.
 * - Without one: the stint on that date; on a transfer day, the new team.
 * - Dates outside every stint: the current team.
 */
function attendanceTeam() {
  return sql`COALESCE(
    (SELECT ${TrainingSessionTable.team_id} FROM ${TrainingSessionTable}
      WHERE ${TrainingSessionTable.session_id} = ${AttendanceTable.session_id}),
    (SELECT ${UserTeamTable.team_id} FROM ${UserTeamTable}
      WHERE ${UserTeamTable.user_id} = ${AttendanceTable.player_id}
        AND ${AttendanceTable.date} >= ${UserTeamTable.join_date}
        AND (${UserTeamTable.leave_date} IS NULL OR ${AttendanceTable.date} <= ${UserTeamTable.leave_date})
      ORDER BY ${UserTeamTable.join_date} DESC, ${UserTeamTable.leave_date} DESC NULLS FIRST
      LIMIT 1),
    ${UserTable.team_id}
  )`;
}

/** Rows for the team in the range; needs a join on `UserTable`. */
export function teamAttendanceIn(team_id: string, range: DateRange) {
  return and(
    eq(attendanceTeam(), team_id),
    withinRange(AttendanceTable.date, range),
  );
}

/** Same, up to today: leaves out leave filed for future sessions. */
export function teamAttendanceToDate(team_id: string, range: DateRange) {
  return and(
    teamAttendanceIn(team_id, range),
    lte(AttendanceTable.date, toIsoDay(new Date())),
  );
}

export function totalCountSql() {
  return countWhen(inArray(AttendanceTable.status, COUNTED_STATUSES));
}

export function attendedCountSql() {
  return countWhen(inArray(AttendanceTable.status, [...ATTENDED_STATUSES]));
}
