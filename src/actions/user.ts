'use server';

import { forbidden, notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { isEmptyObject, isEqual, pick } from 'es-toolkit';

import { toIsoDay } from '@/utils/datetime';
import { AuditVerb, Resource, UserState } from '@/utils/enum';
import { maskId } from '@/utils/formatter';
import { hasPermissions } from '@/utils/permissions';
import { ResponseFactory } from '@/utils/response';

import { recordAudit, toChanges } from '@/lib/audit';
import { ACTION_RATE_LIMIT } from '@/lib/rate-limit';
import {
  deleteFile,
  getFile,
  ImageValidationError,
  uploadImage,
} from '@/lib/storage';

import { getDbErrorMessage } from '@/db/pg-error';
import { isJerseyNumberTaken } from '@/db/player';
import {
  selectActivePlayers,
  selectRegistrationPlayers,
  selectRosterUsers,
  selectUserById,
  selectUsers,
  updateUser,
  updateUserTeamInfo,
} from '@/db/user';
import type {
  EditPersonalInfoValues,
  EditTeamInfoValues,
} from '@/schemas/user';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';

const profile = withResource(Resource.PROFILE);
const registration = withResource(Resource.REGISTRATION);

export const getActivePlayers = withAuth(async ({ team_id }) => {
  if (!team_id) return [];
  return await selectActivePlayers(team_id);
});

/**
 * Full player rows (dob, phone, citizen id) for the registration export,
 * limited to the selected players and to roles that can file a registration.
 */
export const getRegistrationPlayers = registration(
  ['create'],
  async function registrationPlayers({ team_id }, ids: Array<string>) {
    if (!team_id) return [];
    return await selectRegistrationPlayers(team_id, ids);
  },
  false, // reads only
);

export const getUsers = withAuth(
  async ({ team_id }) => await selectUsers(team_id),
);

export const getRoster = withAuth(
  async ({ team_id }) => await selectRosterUsers(team_id),
);

export const getUserProfile = withAuth(async (user, target_id: string) => {
  const { isPlayer, isCoach, isGuest, isAdmin } = hasPermissions(user.role);
  if (isGuest) forbidden();

  const targetUser = await selectUserById(target_id);
  if (!targetUser) notFound();

  // Do NOT enable button if:
  // 1. Current profile is Admin
  // 2. View only mode
  const isOwnProfile = isEqual(user.id, targetUser.id);
  const viewOnly =
    (isAdmin && isOwnProfile) || ((isPlayer || isCoach) && !isOwnProfile);

  // The full citizen ID goes to the member (to edit it) and to admins and
  // captains (to reveal it). Everyone else gets it masked here, so the full
  // number never reaches their browser.
  const { citizen_identification } = targetUser;
  const showCitizenId = isAdmin || isOwnProfile || !!user.is_captain;

  return {
    targetUser:
      showCitizenId || !citizen_identification
        ? targetUser
        : {
            ...targetUser,
            citizen_identification: maskId(citizen_identification),
          },
    viewOnly,
  };
});

export const getAvatar = profile(
  ['view'],
  async function getAvatar(_, image_path: Nullish<string>) {
    if (!image_path) return null;
    // users/<user_id> only
    // reject any path traversal attempts
    if (
      !image_path.startsWith('users/') ||
      image_path.includes('..') ||
      image_path.startsWith('/') ||
      image_path.includes('\\')
    )
      forbidden();

    return await getFile(image_path as string);
  },
);

export const uploadAvatar = profile(
  ['edit'],
  async function uploadAvatar(
    user,
    user_id: string,
    old_path: Nullish<string>,
    file: File,
  ) {
    // Members change their own avatar; admins can change anyone's
    const { isAdmin } = hasPermissions(user.role);
    if (!isAdmin && !isEqual(user.id, user_id)) forbidden();

    const t = await getTranslations('actions.user');

    // Delete only an avatar currently owned by this user:
    // - Legacy keys may have random suffixes (for example, `users/1-abc`).
    if (old_path) {
      const target = await selectUserById(user_id);
      if (!isEqual(old_path, target?.image)) forbidden();
    }

    try {
      const { pathname } = await uploadImage('users/' + user_id, file);

      await updateUser(user_id, { image: pathname });

      if (old_path) {
        await deleteFile(old_path);
      }

      revalidate.user(user_id);

      return ResponseFactory.success(t('avatarUploaded'), {
        image: pathname,
      });
    } catch (error) {
      if (error instanceof ImageValidationError) {
        const tUpload = await getTranslations('actions.upload');
        return ResponseFactory.error(tUpload(error.reason));
      }
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
  ACTION_RATE_LIMIT.upload,
);

export const updatePersonalInfo = profile(
  ['edit'],
  async function updatePersonal(
    user,
    user_id: string,
    values: EditPersonalInfoValues,
  ) {
    const { isAdmin } = hasPermissions(user.role);
    if (!isAdmin && !isEqual(user.id, user_id)) forbidden();

    const t = await getTranslations('actions.user');

    try {
      await updateUser(user_id, values);
      // Field names only: personal details stay out of the log
      await recordAudit(user, {
        resource: Resource.PROFILE,
        action: AuditVerb.PERSONAL_UPDATE,
        target_id: user_id,
        changes: toChanges(null, { fields: Object.keys(values) }),
      });

      revalidate.user(user_id);

      return ResponseFactory.success(t('personalInfoUpdated'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const updateTeamInfo = profile(
  ['edit'],
  async function updateTeam(
    user,
    user_id: string,
    values: EditTeamInfoValues,
    /** Required when the role changes */
    reason?: string,
  ) {
    const { isAdmin } = hasPermissions(user.role);
    // Non-admins may only edit themselves and never change their own role
    if (
      !isAdmin &&
      (!isEqual(user.id, user_id) || !isEqual(values.user.role, user.role))
    ) {
      forbidden();
    }

    // The current role tells which row to remove when switching role
    const target = await selectUserById(user_id);
    if (!target) notFound();

    const t = await getTranslations('actions.user');

    try {
      const { user: userData, player: playerData, coach: coachData } = values;

      // Update role-specific tables based on the user's role
      const { isPlayer, isCoach } = hasPermissions(userData.role);

      // Jersey numbers are unique within a team only
      if (isPlayer && playerData.jersey_number != null) {
        const taken = await isJerseyNumberTaken(
          user.team_id,
          playerData.jersey_number,
          user_id,
        );

        if (taken) {
          return ResponseFactory.error(
            t('jerseyTaken', { number: playerData.jersey_number }),
          );
        }
      }

      // Switching role removes the previous role's row
      const previous = hasPermissions(target.role);
      const switching = !isEqual(target.role, userData.role);

      const why = reason?.trim() || null;
      if (switching && !why) {
        return ResponseFactory.error(t('roleReasonRequired'));
      }

      // `join_date` belongs to the open membership stint, so it is corrected
      // there instead of on the user row.
      const { join_date, ...userColumns } = userData;

      // Going inactive closes the open stint today; coming back opens a new
      // one, so the team history keeps every period the member played.
      const today = toIsoDay(new Date());
      const leaving =
        !isEqual(target.state, UserState.INACTIVE) &&
        isEqual(userData.state, UserState.INACTIVE);
      // `join_date` is only set while a stint is open; older inactive rows may
      // still have one, and those just carry on.
      const returning =
        isEqual(target.state, UserState.INACTIVE) &&
        !isEqual(userData.state, UserState.INACTIVE) &&
        !target.join_date;

      const membership = {
        ...(join_date && !returning && { join_date }),
        ...(leaving && { leave_date: today }),
      };

      await updateUserTeamInfo(user_id, {
        user: userColumns,
        membership: isEmptyObject(membership) ? undefined : membership,
        rejoin: returning
          ? { team_id: target.team_id, join_date: today }
          : undefined,
        player: isPlayer ? playerData : undefined,
        coach: isCoach ? coachData : undefined,
        remove: {
          player: switching && previous.isPlayer,
          coach: switching && previous.isCoach,
        },
      });

      // The form sends both role sets; keep the target role's
      const details = (row: object, values: object) =>
        pick(row as Record<string, unknown>, Object.keys(values));
      await recordAudit(user, {
        ...(switching
          ? { resource: Resource.ACCOUNTS, action: AuditVerb.ROLE_CHANGE }
          : { resource: Resource.PROFILE, action: AuditVerb.TEAM_UPDATE }),
        target_id: user_id,
        reason: switching ? why : null,
        changes: toChanges(
          {
            ...details(target, userData),
            ...details({ ...target.player }, isPlayer ? playerData : {}),
            ...details({ ...target.coach }, isCoach ? coachData : {}),
          },
          {
            ...userData,
            ...(isPlayer && playerData),
            ...(isCoach && coachData),
          },
        ),
      });

      revalidate.user(user_id);

      return ResponseFactory.success(t('teamInfoUpdated'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
