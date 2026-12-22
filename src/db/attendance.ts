import { desc, eq } from 'drizzle-orm';

import db from '@/drizzle';
import {
  AttendanceTable,
  type InsertAttendance,
} from '@/drizzle/schema/attendance';
import { UserTable } from '@/drizzle/schema/user';
import type { AttendanceStats, AttendanceWithPlayer } from '@/types/attendance';
import type { DataWithStats, DateRange } from '@/types/common';

import {
  tallyAttendance,
  teamAttendanceIn,
  untilToday,
} from './attendance-utils';

export async function selectAttendances(
  team_id: string,
  range: DateRange,
): Promise<DataWithStats<AttendanceWithPlayer, AttendanceStats>> {
  try {
    // Joining the player supplies the name and the fallback team
    const rows = await db
      .select({
        attendance: AttendanceTable,
        name: UserTable.name,
      })
      .from(AttendanceTable)
      .innerJoin(UserTable, eq(UserTable.id, AttendanceTable.player_id))
      .where(teamAttendanceIn(team_id, range))
      .orderBy(desc(AttendanceTable.date), desc(AttendanceTable.status));

    const records: Array<AttendanceWithPlayer> = rows.map(
      ({ attendance, name }) => ({
        ...attendance,
        player: { user: { name } },
      }),
    );

    const { on_time, late, absent } = tallyAttendance(records);
    // Upcoming leave is listed and counted, but doesn't lower the rate yet
    const { to: until } = untilToday(range);
    const { rate } = tallyAttendance(
      records.filter(({ date }) => date <= until),
    );

    return {
      data: records,
      stats: {
        on_time_count: on_time,
        late_count: late,
        absent_count: absent,
        present_rate: rate,
      },
    };
  } catch {
    return {
      data: [],
      stats: {
        on_time_count: 0,
        late_count: 0,
        absent_count: 0,
        present_rate: 0,
      },
    };
  }
}

export async function insertAttendance(attendance: InsertAttendance) {
  return await db
    .insert(AttendanceTable)
    .values(attendance)
    .returning({ attendance_id: AttendanceTable.attendance_id });
}

export async function updateAttendance(
  attendance_id: string,
  attendance: Partial<InsertAttendance>,
) {
  return await db
    .update(AttendanceTable)
    .set(attendance)
    .where(eq(AttendanceTable.attendance_id, attendance_id));
}

export async function deleteAttendance(attendance_id: string) {
  return await db
    .delete(AttendanceTable)
    .where(eq(AttendanceTable.attendance_id, attendance_id));
}
