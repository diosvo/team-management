import { z } from 'zod';

import {
  COACH_VALIDATION,
  PLAYER_VALIDATION,
  USER_SCHEMA_VALIDATION,
} from './utils';
const {
  position: PlayerPosition,
  jersey_number,
  jersey_name,
  shirt_size,
  short_size,
  short_form,
} = PLAYER_VALIDATION;
const { position: CoachPosition } = COACH_VALIDATION;

const {
  name,
  dob,
  optional_email,
  phone_number,
  citizen_identification,
  role,
  state,
  join_date,
} = USER_SCHEMA_VALIDATION;

export const AddUserSchema = z.object({
  name,
  email: optional_email,
  dob,
  role,
  state,
  join_date,
  position: z.union([PlayerPosition, CoachPosition]).nullish(),
});

/** Most members one Add submits. */
export const MAX_NEW_MEMBERS = 20;

/**
 * Members added in one submit.
 * - 1 to `MAX_NEW_MEMBERS` rows.
 * - An email can't repeat across rows (case-insensitive).
 */
export const AddUsersSchema = z.object({
  users: z
    .array(AddUserSchema)
    .min(1)
    .max(MAX_NEW_MEMBERS)
    .superRefine((users, ctx) => {
      const seen = new Set<string>();
      users.forEach(({ email }, index) => {
        const key = email?.trim().toLowerCase();
        if (!key) return;
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            message: 'emailRepeated',
            path: [index, 'email'],
          });
        }
        seen.add(key);
      });
    }),
});

export const EditTeamInfoSchema = z.object({
  user: z.object({
    role,
    state,
    join_date,
  }),
  player: z.object({
    jersey_number,
    jersey_name,
    shirt_size,
    short_size,
    short_form,
    position: PlayerPosition.nullish(),
  }),
  coach: z.object({ position: CoachPosition }),
});

export const EditPersonalInfoSchema = z.object({
  name,
  dob,
  phone_number,
  citizen_identification,
});

export type AddUserValues = z.infer<typeof AddUserSchema>;
export type AddUsersValues = z.infer<typeof AddUsersSchema>;
export type AddUsersInput = z.input<typeof AddUsersSchema>;
export type EditTeamInfoValues = z.infer<typeof EditTeamInfoSchema>;
export type EditPersonalInfoValues = z.infer<typeof EditPersonalInfoSchema>;
