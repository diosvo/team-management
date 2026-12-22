'use server';

import { getTranslations } from 'next-intl/server';

import { AuditVerb, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';
import { ACTION_RATE_LIMIT } from '@/lib/rate-limit';
import {
  deleteFile,
  getFile,
  ImageValidationError,
  uploadImage,
} from '@/lib/storage';

import { countTeamMatches } from '@/db/match';
import { getDbErrorMessage } from '@/db/pg-error';
import { deleteTeam, insertTeam, selectTeams, updateTeam } from '@/db/team';
import { TeamTable } from '@/drizzle/schema';
import { UpsertTeamSchema, type UpsertTeamSchemaValues } from '@/schemas/team';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const teams = withResource(Resource.TEAMS);

const AUDIT = {
  resource: Resource.TEAMS,
  table: TeamTable,
  column: TeamTable.team_id,
};

/** @returns A list of teams as opponents */
export const getTeams = withAuth(selectTeams);

export const upsertTeam = teams(
  ['create', 'edit'],
  async function upsert(user, team_id: string, values: UpsertTeamSchemaValues) {
    const parsed = UpsertTeamSchema.safeParse(values);
    if (!parsed.success) return await invalidInput();
    const team = parsed.data;

    const t = await getTranslations('actions.team');
    try {
      await audited(user, { ...AUDIT, id: team_id, values: team }, () =>
        team_id ? updateTeam(team_id, team) : insertTeam(team),
      );

      revalidate.teams();

      return ResponseFactory.success(t(team_id ? 'updated' : 'added'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const getLogo = teams(
  ['view'],
  async function getAvatar(_, image: Nullish<string>) {
    if (!image) return null;

    return await getFile(image);
  },
);

export const uploadLogo = teams(
  ['create', 'edit'],
  async function upload(
    user,
    team_id: string,
    old_path: Nullish<string>,
    file: File,
  ) {
    const t = await getTranslations('actions.team');

    try {
      const { pathname } = await uploadImage('teams/' + team_id, file);

      await audited(
        user,
        {
          ...AUDIT,
          action: AuditVerb.LOGO_UPLOAD,
          id: team_id,
          values: { image: pathname },
        },
        () => updateTeam(team_id, { image: pathname }),
      );

      if (old_path) {
        await deleteFile(old_path);
      }

      revalidate.teams();

      return ResponseFactory.success(t('logoUploaded'), {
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

export const removeTeam = teams(
  ['delete'],
  async function remove(user, team_id: string) {
    const t = await getTranslations('actions.team');
    try {
      // Matches restrict the delete; avoid a raw foreign key error
      const matchCount = await countTeamMatches(team_id);

      if (matchCount > 0) {
        return ResponseFactory.error(t('hasMatches', { count: matchCount }));
      }

      await audited(user, { ...AUDIT, id: team_id }, () => deleteTeam(team_id));

      revalidate.teams();

      return ResponseFactory.success(t('deleted'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
