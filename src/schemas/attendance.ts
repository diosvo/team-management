import { z } from 'zod';

import { SELECTABLE_ATTENDANCE_STATUS } from '@/utils/constants';
import { AttendanceStatus } from '@/utils/enum';

import { clubDay } from './utils';

export const UpsertAttendanceSchema = z.object({
  player_id: z.string().default(''),
  date: clubDay,
  status: z.enum(SELECTABLE_ATTENDANCE_STATUS).default(AttendanceStatus.ABSENT),
  reason: z.string().max(128).nullable(),
});

export const BulkAttendanceSchema = z.object({
  date: clubDay,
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
