import { z } from 'zod';

import { SELECTABLE_TEST_TYPES } from '@/utils/constants';
import { TestTypeUnit } from '@/utils/enum';
import { toScore } from '@/utils/score';

/** An optional score as the input's string: a comma reads as a dot. */
const optionalScore = z
  .string()
  .overwrite((value) => toScore(value) ?? value)
  .refine((value) => toScore(value) !== null, { error: 'nonNegative' });

export const UpsertTestTypeSchema = z.object({
  name: z.string().min(3).max(64),
  unit: z.enum(SELECTABLE_TEST_TYPES).default(TestTypeUnit.REPS),
  direction: z.enum(['higher', 'lower']).default('higher'),
  // Kept as the input's string; empty means no target.
  target: optionalScore.default(''),
});

export type UpsertTestTypeSchemaValues = z.infer<typeof UpsertTestTypeSchema>;

export const TestNoteSchema = z.object({
  // Empty = a general note, not tied to a test type.
  type_id: z.string().default(''),
  content: z.string().trim().min(3).max(1000),
  goal: optionalScore.default(''),
});

export type TestNoteSchemaValues = z.infer<typeof TestNoteSchema>;
