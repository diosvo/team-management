import { desc, eq } from 'drizzle-orm';

import { AttendanceStatus } from '@/utils/enum';

import db from '@/drizzle';
import {
  AttendanceTable,
  type InsertAttendance,
} from '@/drizzle/schema/attendance';
import { UserTable } from '@/drizzle/schema/user';
import type { AttendanceStats, AttendanceWithPlayer } from '@/types/attendance';
import type { DataWithStats, DateRange } from '@/types/common';

import { teamAttendanceIn } from './attendance-utils';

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

    // Calculate statistics
    const total_records = records.length;
    const absent_count = records.filter(
      ({ status }) => status === AttendanceStatus.ABSENT,
    ).length;
    const present_rate = total_records
      ? ((total_records - absent_count) / total_records) * 100
      : 0;

    return {
      data: records,
      stats: {
        absent_count,
        present_rate: parseFloat(present_rate.toFixed(2)),
      },
    };
  } catch {
    return {
      data: [],
      stats: {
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
