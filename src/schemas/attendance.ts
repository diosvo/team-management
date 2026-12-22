import { z } from 'zod';

import { SELECTABLE_ATTENDANCE_STATUS } from '@/utils/constants';
import { AttendanceStatus } from '@/utils/enum';

export const AttendanceStatusSchema = z.enum(SELECTABLE_ATTENDANCE_STATUS);

export const UpsertAttendanceSchema = z.object({
  player_id: z.string().default(''),
  date: z.iso.date(),
  status: z.enum(SELECTABLE_ATTENDANCE_STATUS).default(AttendanceStatus.ABSENT),
  reason: z.string().max(128).nullable(),
});

/** One saved record: a leave request, or a row of Mark Attendance. */
export const SubmitLeaveSchema = UpsertAttendanceSchema.extend({
  player_id: z.string().min(1),
  status: AttendanceStatusSchema,
  // Mark Attendance leaves it out when there is none
  reason: UpsertAttendanceSchema.shape.reason.optional(),
});

export type SubmitLeaveValues = z.infer<typeof SubmitLeaveSchema>;

export const BulkAttendanceSchema = z.object({
  date: z.string(),
  attendances: z.array(
    z.object({
      player_id: z.string(),
      status: z
        .enum(SELECTABLE_ATTENDANCE_STATUS)
        .default(AttendanceStatus.ABSENT),
      reason: z.string().max(128).optional(),
    }),
  ),
});

export type UpsertAttendanceSchemaValues = z.infer<
  typeof UpsertAttendanceSchema
>;
export type BulkAttendanceSchemaValues = z.input<typeof BulkAttendanceSchema>;
