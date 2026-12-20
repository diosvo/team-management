'use server';

import { forbidden, notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ESTABLISHED_DATE } from '@/utils/constants';
import { isPlaceholderEmail, placeholderEmail } from '@/utils/email';
import {
  Action,
  AuditVerb,
  type CoachPosition,
  type PlayerPosition,
  Resource,
} from '@/utils/enum';
import { hasPermissions } from '@/utils/permissions';
import { type Response, ResponseFactory } from '@/utils/response';

import { recordAudit, toChanges } from '@/lib/audit';
import auth from '@/lib/auth';
import { sendPasswordSetup } from '@/lib/password-setup';
import { ACTION_RATE_LIMIT } from '@/lib/rate-limit';

import {
  deletePasswordLinks,
  deleteSessions,
  isHistoryRecorded,
  isPasswordSet,
  selectAccounts,
} from '@/db/account';
import { insertCoach } from '@/db/coach';
import { updateAccountUnlocked } from '@/db/login-attempt';
import { getDbErrorMessage, isUniqueViolation } from '@/db/pg-error';
import { insertPlayer } from '@/db/player';
import { deleteUser, selectUserById, updateUser } from '@/db/user';
import { insertMembership } from '@/db/user-team';
import type { User } from '@/drizzle/schema/user';
import type { UpdateAccountValues } from '@/schemas/account';
import {
  AddUsersSchema,
  type AddUsersValues,
  type AddUserValues,
} from '@/schemas/user';

import { withResource } from './auth';
import { revalidate } from './cache';

const accounts = withResource(Resource.ACCOUNTS);

/** The target member, or 404 when they don't exist or sit on another team. */
async function findTeamMember({ team_id }: User, user_id: string) {
  const target = await selectUserById(user_id);
  if (!target || target.team_id !== team_id) notFound();
  return target;
}

/** Accounts on the admin's team, with how far each got with signing in. */
export const getAccounts = accounts(['view'], async function list({ team_id }) {
  return await selectAccounts(team_id);
});

/** Creates one member without a password; returns their real email or `null`. */
async function addMember(user: User, values: AddUserValues) {
  const { team_id } = user;
  // `join_date` opens the membership stint rather than sitting on the user
  const { join_date, dob, position, email, ...details } = values;
  const realEmail = email?.trim().toLowerCase() || null;
  const { isPlayer, isCoach } = hasPermissions(details.role);

  // Create the user in the auth system without a password
  const { internalAdapter } = await auth.$context;
  const created = await internalAdapter.createUser(
    {
      ...details,
      email: realEmail ?? placeholderEmail(),
      team_id,
      emailVerified: false,
    },
    // An admin provisions the member, as the admin plugin does
    { method: 'admin' },
  );

  // The auth adapter drops fields it doesn't know, such as `dob`
  if (dob) await updateUser(created.id, { dob });

  await insertMembership(created.id, team_id, join_date ?? ESTABLISHED_DATE);

  if (isPlayer) {
    await insertPlayer({
      id: created.id,
      position: position as PlayerPosition,
    });
  }

  if (isCoach) {
    await insertCoach({
      id: created.id,
      position: position as CoachPosition,
    });
  }

  await recordAudit(user, {
    resource: Resource.ACCOUNTS,
    action: Action.CREATE,
    target_id: created.id,
    changes: toChanges(null, { ...values, email: realEmail }),
  });

  if (realEmail) await sendPasswordSetup(realEmail);

  return realEmail;
}

/**
 * A row the batch couldn't add.
 * - `index`: its position in the submit.
 * - `field`: the input to fix; `null` when no single input is at fault.
 */
export type FailedMember = {
  index: number;
  message: string;
  field: Nullable<'email'>;
};

/**
 * Creates up to `MAX_NEW_MEMBERS` members without a password.
 * - With an email: sends a set-password link.
 * - Without: kept as "No email" until an admin adds one.
 * - Adds rows one by one; a failed row doesn't stop the rest.
 * - `data.failed` lists the rows that weren't added.
 * - One submit spends one `ACTION_RATE_LIMIT.accountCreate` slot.
 */
export const createAccounts = accounts(
  ['create'],
  async function invite(
    user,
    values: AddUsersValues,
  ): Promise<Response<{ failed: Array<FailedMember> }>> {
    const t = await getTranslations('actions.account');

    const parsed = AddUsersSchema.safeParse(values);
    if (!parsed.success) return ResponseFactory.error(t('invalidRows'));

    const { users } = parsed.data;
    const failed: Array<FailedMember> = [];
    let lastEmail: Nullable<string> = null;

    for (const [index, member] of users.entries()) {
      try {
        lastEmail = await addMember(user, member);
      } catch (error) {
        failed.push(
          isUniqueViolation(error, 'user_email_unique')
            ? { index, message: t('emailTaken'), field: 'email' }
            : { index, message: getDbErrorMessage(error).message, field: null },
        );
      }
    }

    const added = users.length - failed.length;

    if (added > 0) {
      revalidate.roster();
      revalidate.accounts();
    }

    if (failed.length > 0) {
      const message =
        users.length === 1
          ? failed[0]!.message
          : t('addedSome', { added, total: users.length });
      return { success: false, message, data: { failed } };
    }

    if (users.length > 1) {
      return ResponseFactory.success(t('addedMany', { count: added }), {
        failed,
      });
    }

    const message = lastEmail
      ? t('invited')
      : t('addedNoEmail', { name: users[0]!.name });
    return ResponseFactory.success(message, { failed });
  },
  ACTION_RATE_LIMIT.accountCreate,
);

// Updates an existing account's details, including name and email.
export const updateAccount = accounts(
  ['edit'],
  async function update(user, user_id: string, values: UpdateAccountValues) {
    // Your own account is read-only here
    if (user.id === user_id) forbidden();
    const t = await getTranslations('actions.account');
    const target = await findTeamMember(user, user_id);

    const wanted = values.email?.trim().toLowerCase() ?? '';
    // Blank keeps a placeholder; a real email can't be taken away
    if (!wanted && !isPlaceholderEmail(target.email)) {
      return ResponseFactory.error(t('emailRequired'));
    }

    const email = wanted || target.email;
    const emailChanged = email !== target.email;

    try {
      await updateUser(user_id, {
        name: values.name,
        email,
        ...(emailChanged && { emailVerified: false }),
      });

      if (emailChanged) await deletePasswordLinks(user_id);

      await recordAudit(user, {
        resource: Resource.ACCOUNTS,
        action: Action.EDIT,
        target_id: user_id,
        changes: toChanges(target, { name: values.name, email }),
      });

      revalidate.accounts();
      revalidate.roster();
      revalidate.user(user_id);
    } catch (error) {
      if (isUniqueViolation(error, 'user_email_unique')) {
        return ResponseFactory.error(t('emailTaken'));
      }

      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }

    if (!emailChanged || (await isPasswordSet(user_id))) {
      return ResponseFactory.success(t('updated'));
    }

    try {
      await sendPasswordSetup(email);
      return ResponseFactory.success(t('linkSent', { email }));
    } catch {
      return ResponseFactory.error(t('updatedLinkFailed'));
    }
  },
);

/** Emails a fresh "Create a new password" link: a re-invite or a reset. */
export const sendPasswordLink = accounts(
  ['edit'],
  async function sendLink(user, user_id: string) {
    if (user.id === user_id) forbidden();
    const t = await getTranslations('actions.account');
    const target = await findTeamMember(user, user_id);

    if (isPlaceholderEmail(target.email)) {
      return ResponseFactory.error(t('noEmail', { name: target.name }));
    }

    try {
      await sendPasswordSetup(target.email);
      await recordAudit(user, {
        resource: Resource.ACCOUNTS,
        action: AuditVerb.PASSWORD_LINK,
        target_id: user_id,
      });

      revalidate.accounts();

      return ResponseFactory.success(t('linkSent', { email: target.email }));
    } catch {
      return ResponseFactory.error(t('linkFailed'));
    }
  },
  ACTION_RATE_LIMIT.email,
);

/** Ends every session of another member, from their next request. */
export const removeSessions = accounts(
  ['edit'],
  async function signOut(user, user_id: string) {
    // Use the avatar menu to sign yourself out
    if (user.id === user_id) forbidden();
    const target = await findTeamMember(user, user_id);

    const t = await getTranslations('actions.account');

    try {
      await deleteSessions(user_id);
      await recordAudit(user, {
        resource: Resource.ACCOUNTS,
        action: AuditVerb.SIGN_OUT,
        target_id: user_id,
      });

      revalidate.accounts();

      return ResponseFactory.success(t('signedOut', { name: target.name }));
    } catch {
      return ResponseFactory.error(t('signOutFailed'));
    }
  },
);

/**
 * Lifts a lockout from repeated wrong passwords, so the member can sign in
 * right away instead of waiting it out.
 */
export const removeLock = accounts(
  ['edit'],
  async function unlock(user, user_id: string) {
    // A locked admin can't reach this page to unlock themselves
    if (user.id === user_id) forbidden();
    const target = await findTeamMember(user, user_id);

    const t = await getTranslations('actions.account');

    try {
      await updateAccountUnlocked(user_id);

      revalidate.accounts();

      return ResponseFactory.success(t('unlocked', { name: target.name }));
    } catch {
      return ResponseFactory.error(t('unlockFailed'));
    }
  },
);

/** Deletes a member added by mistake; one with history goes Inactive instead. */
export const removeAccount = accounts(
  ['delete'],
  async function remove(user, user_id: string, reason: string) {
    // An admin can't lock themselves out
    if (user.id === user_id) forbidden();
    const target = await findTeamMember(user, user_id);

    const t = await getTranslations('actions.account');

    const why = reason?.trim();
    if (!why) return ResponseFactory.error(t('reasonRequired'));

    if (await isHistoryRecorded(user_id)) {
      return ResponseFactory.error(t('hasHistory', { name: target.name }));
    }

    try {
      await deleteUser(user_id);
      await recordAudit(user, {
        resource: Resource.ACCOUNTS,
        action: Action.DELETE,
        target_id: user_id,
        changes: toChanges(target),
        reason: why,
      });

      revalidate.accounts();
      revalidate.roster();

      return ResponseFactory.success(t('deleted'));
    } catch {
      return ResponseFactory.error(t('deleteFailed'));
    }
  },
);
