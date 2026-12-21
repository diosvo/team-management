import { and, eq, isNull, lte, or, sql } from 'drizzle-orm';

import db from '@/drizzle';
import { UserTable } from '@/drizzle/schema/user';

/** Consecutive failed sign-ins that lock the account. */
export const MAX_FAILED_LOGINS = 5;

/** How long a locked account refuses every sign-in. */
export const LOCK_MINUTES = 15;

const byEmail = (email: string) => eq(UserTable.email, email.toLowerCase());

/** No lock, or one that has run out. */
const notLocked = or(
  isNull(UserTable.locked_until),
  lte(UserTable.locked_until, sql`now()`),
);

/**
 * @description
 * - Returns the unlock time if the account is locked.
 * - Returns `null` for unlocked or unknown accounts.
 */
export async function selectLockedUntil(email: string) {
  const [row] = await db
    .select({ locked_until: UserTable.locked_until })
    .from(UserTable)
    .where(byEmail(email));

  const lockedUntil = row?.locked_until;
  return lockedUntil && lockedUntil > new Date() ? lockedUntil : null;
}

/**
 * @description
 * - Records one failed sign-in atomically.
 * - Locks the account at the failure limit and resets the counter.
 * - Skips an active lock: in-flight failures can't extend it or re-send the email.
 * @returns The user when newly locked; otherwise `null`.
 */
export async function updateFailedLogin(email: string) {
  const next = sql`${UserTable.failed_login_attempts} + 1`;
  const reachesLimit = sql`${next} >= ${MAX_FAILED_LOGINS}`;

  const [row] = await db
    .update(UserTable)
    .set({
      failed_login_attempts: sql`CASE WHEN ${reachesLimit} THEN 0 ELSE ${next} END`,
      locked_until: sql`CASE WHEN ${reachesLimit} THEN now() + make_interval(mins => ${LOCK_MINUTES}) ELSE ${UserTable.locked_until} END`,
    })
    .where(and(byEmail(email), notLocked))
    .returning({
      name: UserTable.name,
      email: UserTable.email,
      failed_login_attempts: UserTable.failed_login_attempts,
      locked_until: UserTable.locked_until,
    });

  const justLocked =
    row?.failed_login_attempts === 0 &&
    !!row.locked_until &&
    row.locked_until > new Date();

  return justLocked ? row : null;
}

/** A successful sign-in clears the failure count and any expired lock. */
export async function updateLoginSucceeded(email: string) {
  await db
    .update(UserTable)
    .set({ failed_login_attempts: 0, locked_until: null })
    .where(byEmail(email));
}

/** An admin lifts the lock and clears the failure count. */
export async function updateAccountUnlocked(user_id: string) {
  await db
    .update(UserTable)
    .set({ failed_login_attempts: 0, locked_until: null })
    .where(eq(UserTable.id, user_id));
}
