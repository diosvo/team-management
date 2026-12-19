import { z } from 'zod';

import {
  DEFAULT_DOB,
  ESTABLISHED_DATE,
  SELECTABLE_COACH_POSITIONS,
  SELECTABLE_PLAYER_POSITIONS,
  SELECTABLE_USER_ROLES,
  SELECTABLE_USER_STATES,
} from '@/utils/constants';
import {
  CoachPosition,
  JERSEY_SIZES,
  PlayerPosition,
  SHORT_FORMS,
  UserRole,
  UserState,
} from '@/utils/enum';

// date() - YYYY-MM-DD

export const USER_SCHEMA_VALIDATION = {
  team_id: z.uuid(),
  name: z.string().min(6).max(128).trim().default(''),
  dob: z.iso.date().nullable().default(DEFAULT_DOB),
  email: z.email(),
  /** Blank adds the member now; a real email can be added to invite later. */
  optional_email: z.union([z.email(), z.literal('')]).optional(),
  phone_number: z.union([z.string().length(10).nullish(), z.literal('')]),
  citizen_identification: z.union([
    z.string().length(12).nullish(),
    z.literal(''),
  ]),
  state: z.enum(SELECTABLE_USER_STATES).default(UserState.UNKNOWN),
  role: z.enum(SELECTABLE_USER_ROLES).default(UserRole.PLAYER),
  join_date: z.iso.date().nullable().default(ESTABLISHED_DATE),
};

export const PLAYER_VALIDATION = {
  position: z.enum(SELECTABLE_PLAYER_POSITIONS).default(PlayerPosition.UNKNOWN),
  // Handle empty strings before the coercion, unless it automatically converts empty string to 0
  jersey_number: z
    .union([
      z.literal('').transform(() => null),
      z.literal(null),
      z.literal(undefined),
      z.coerce.number().min(0).max(99),
    ])
    .optional(),
  // Printed on the back of the jersey; blank clears it
  jersey_name: z
    .string()
    .trim()
    .max(20)
    .transform((value) => value || null)
    .nullish(),
  shirt_size: z.enum(JERSEY_SIZES).nullish(),
  short_size: z.enum(JERSEY_SIZES).nullish(),
  short_form: z.enum(SHORT_FORMS).nullish(),
  // Temporarily disabled
  // height: z.coerce.number().int().min(0).max(200).nullish(),
  // weight: z.coerce.number().int().min(0).max(100).nullish(),
};

export const COACH_VALIDATION = {
  position: z.enum(SELECTABLE_COACH_POSITIONS).default(CoachPosition.UNKNOWN),
};
