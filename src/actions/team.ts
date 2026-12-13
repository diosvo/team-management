'use server';

import { getTranslations } from 'next-intl/server';

import { ResponseFactory } from '@/utils/response';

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
import type { UpsertTeamSchemaValues } from '@/schemas/team';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';

const teams = withResource('teams');

/** @returns A list of teams as opponents */
export const getTeams = withAuth(selectTeams);

export const upsertTeam = teams(
  ['create', 'edit'],
  async function upsert(_, team_id: string, team: UpsertTeamSchemaValues) {
    const t = await getTranslations('actions.team');
    try {
      if (team_id) {
        await updateTeam(team_id, team);
      } else {
        await insertTeam(team);
      }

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
    _,
    team_id: string,
    old_path: Nullish<string>,
    file: File,
  ) {
    const t = await getTranslations('actions.team');

    try {
      const { pathname } = await uploadImage('teams/' + team_id, file);

      await updateTeam(team_id, { image: pathname });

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
  async function remove(_, team_id: string) {
    const t = await getTranslations('actions.team');
    try {
      // `match.home_team` / `away_team` are `restrict`: without this the
      // delete comes back as a raw foreign key error naming a constraint.
      const matchCount = await countTeamMatches(team_id);

      if (matchCount > 0) {
        return ResponseFactory.error(t('hasMatches', { count: matchCount }));
      }

      await deleteTeam(team_id);

      revalidate.teams();

      return ResponseFactory.success(t('deleted'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);
