'use server';

import { forbidden } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { type AttendanceStatus, AuditVerb, Resource } from '@/utils/enum';
import { hasPermissions } from '@/utils/permissions';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';

import {
  deleteAttendance,
  insertAttendance,
  selectAttendances,
  updateAttendance,
} from '@/db/attendance';
import { getDbErrorMessage } from '@/db/pg-error';
import { selectRule } from '@/db/rule';
import type { InsertAttendance } from '@/drizzle/schema';
import { AttendanceTable } from '@/drizzle/schema';
import type { DateRange } from '@/types/common';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';

const attendance = withResource(Resource.ATTENDANCE);

/** Attendance is judged against the team rule: keep its version. */
const audit = async (team_id: string) => ({
  resource: Resource.ATTENDANCE,
  table: AttendanceTable,
  column: AttendanceTable.attendance_id,
  rule_version: (await selectRule(team_id))?.rule_updated_at ?? null,
});

export const getAttendances = withAuth(
  async ({ team_id }, range: DateRange) =>
    await selectAttendances(team_id, range),
);

export const submitLeave = attendance(
  ['create'],
  async function submit(user, values: InsertAttendance) {
    // Players may only submit leave for themselves
    const { isPlayer } = hasPermissions(user.role);
    if (isPlayer && values.player_id !== user.id) forbidden();

    const t = await getTranslations('actions.attendance');

    try {
      await audited(
        user,
        {
          ...(await audit(user.team_id)),
          id: null,
          action: AuditVerb.LEAVE_SUBMIT,
          values,
        },
        () => insertAttendance(values),
      );

      revalidate.attendances();

      return ResponseFactory.success(t('leaveSubmitted'));
    } catch (error) {
      const { message, constraint } = getDbErrorMessage(error);
      if (constraint === 'attendance_player_id_player_id_fk') {
        return ResponseFactory.error(t('invalidPlayer'));
      }

      // Session-less records collide per date, session-linked ones per session.
      if (
        constraint === 'unique_player_per_date' ||
        constraint === 'unique_player_per_session'
      ) {
        const shortId = values.player_id.slice(0, 8);
        return ResponseFactory.error(t('alreadySubmitted', { id: shortId }));
      }

      return ResponseFactory.error(message);
    }
  },
);

export const updateStatus = attendance(
  ['edit'],
  async function update(user, attendance_id: string, status: AttendanceStatus) {
    const t = await getTranslations('actions.attendance');
    try {
      await audited(
        user,
        {
          ...(await audit(user.team_id)),
          id: attendance_id,
          values: { status },
        },
        () => updateAttendance(attendance_id, { status }),
      );

      revalidate.attendances();

      return ResponseFactory.success(t('statusUpdated'));
    } catch (error) {
      const shortId = attendance_id.slice(0, 8);
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(`${message} (id: ${shortId})`);
    }
  },
);

export const removeAttendance = attendance(
  ['delete'],
  async function remove(user, attendance_id: string) {
    const t = await getTranslations('actions.attendance');
    try {
      await audited(
        user,
        { ...(await audit(user.team_id)), id: attendance_id },
        () => deleteAttendance(attendance_id),
      );

      revalidate.attendances();

      return ResponseFactory.success(t('deleted'));
    } catch (error) {
      const shortId = attendance_id.slice(0, 8);
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(`${message} (id: ${shortId})`);
    }
  },
);
