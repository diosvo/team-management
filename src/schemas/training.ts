import { isNil } from 'es-toolkit';
import { z } from 'zod';

import { CURRENT_DATE } from '@/utils/constants';
import { RepeatUnit, SessionStatus, SessionType } from '@/utils/enum';

const timeRange = {
  check: (data: Partial<{ start_time: string; end_time: string }>) => {
    // Validate that end_time is after start_time
    if (data.start_time && data.end_time) {
      return data.end_time > data.start_time;
    }
    return true;
  },
  error: {
    message: 'endTimeAfterStartTime',
    path: ['end_time'],
  },
};

// An empty number input arrives as '' (or NaN), which means "no threshold".
const minPlayers = z.preprocess(
  (value) =>
    value === '' || isNil(value) || Number.isNaN(value) ? null : value,
  z.coerce.number().int().min(1).max(50).nullable(),
);

/** Upper bound of "repeat every N days/weeks", matching the DB check. */
export const MAX_REPEAT_EVERY = 30;

const notes = z.string().trim().max(256).nullable().default(null);

export const UpsertSessionSchema = z
  .object({
    date: z.iso.date().default(CURRENT_DATE),
    start_time: z.iso.time().default('20:00'),
    end_time: z.iso.time().default('22:00'),
    location_id: z.uuid().nullable().optional(),
    coach_id: z.string().nullable().optional(),
    type: z.enum(SessionType).default(SessionType.TRAINING),
    // New sessions start as drafts: validated first, then published.
    status: z.enum(SessionStatus).default(SessionStatus.DRAFT),
    min_players: minPlayers.default(null),
    notes,
  })
  .refine(timeRange.check, timeRange.error);

export type UpsertSessionSchemaValues = z.infer<typeof UpsertSessionSchema>;

/** Inline resolutions from the conflict panel and calendar drag-and-drop. */
export const PatchSessionSchema = z
  .object({
    date: z.iso.date(),
    start_time: z.iso.time(),
    end_time: z.iso.time(),
    location_id: z.uuid().nullable(),
    status: z.enum(SessionStatus),
  })
  .partial()
  .refine(timeRange.check, timeRange.error);

export type PatchSessionSchemaValues = z.infer<typeof PatchSessionSchema>;

export const UpsertTemplateSchema = z
  .object({
    name: z.string().trim().min(1, 'required').max(64),
    type: z.enum(SessionType).default(SessionType.TRAINING),
    repeat_every: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_REPEAT_EVERY)
      .default(1),
    repeat_unit: z.enum(RepeatUnit).default(RepeatUnit.WEEK),
    // ISO weekdays, 1 = Monday ... 7 = Sunday.
    days_of_week: z.array(z.int().min(1).max(7)).default([1]),
    start_time: z.iso.time().default('20:00'),
    end_time: z.iso.time().default('22:00'),
    location_id: z.uuid().nullable().optional(),
    is_active: z.boolean().default(true),
  })
  .refine(timeRange.check, timeRange.error)
  .refine(
    ({ repeat_unit, days_of_week }) =>
      repeat_unit === RepeatUnit.DAY || days_of_week.length > 0,
    { message: 'pickWeekday', path: ['days_of_week'] },
  );

export type UpsertTemplateSchemaValues = z.infer<typeof UpsertTemplateSchema>;
