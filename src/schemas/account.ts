import { z } from 'zod';

import { USER_SCHEMA_VALIDATION } from './utils';

const { name, optional_email } = USER_SCHEMA_VALIDATION;

/** The sign-in identity an admin can fix; email blank only while none (`updateAccount`). */
export const UpdateAccountSchema = z.object({ name, email: optional_email });

export type UpdateAccountValues = z.infer<typeof UpdateAccountSchema>;
