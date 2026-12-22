'use server';

import { getTranslations } from 'next-intl/server';
import { isPast } from 'date-fns';

import { Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';

import {
  deleteAchievement,
  insertAchievement,
  selectAchievements,
  selectPlayerLeagueStatSuggestions,
  updateAchievement,
} from '@/db/achievement';
import { selectLeagueById } from '@/db/league';
import { getDbErrorMessage } from '@/db/pg-error';
import { AchievementTable } from '@/drizzle/schema';
import {
  UpsertAchievementSchema,
  type UpsertAchievementSchemaValues,
} from '@/schemas/achievement';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const achievements = withResource(Resource.ACHIEVEMENTS);

const AUDIT = {
  resource: Resource.ACHIEVEMENTS,
  table: AchievementTable,
  column: AchievementTable.achievement_id,
};

export const getAchievements = withAuth(
  async ({ team_id }) => await selectAchievements(team_id),
);

export const getPlayerLeagueStatSuggestions = achievements(
  ['create', 'edit'],
  async (_, league_id: string) =>
    await selectPlayerLeagueStatSuggestions(league_id),
);

export const upsertAchievement = achievements(
  ['create', 'edit'],
  async function upsert(
    user,
    achievement_id: string,
    values: UpsertAchievementSchemaValues,
  ) {
    const parsed = UpsertAchievementSchema.safeParse(values);
    if (!parsed.success) return await invalidInput();
    const achievement = parsed.data;

    const { team_id } = user;
    const t = await getTranslations('actions.achievement');

    if (achievement.league_id) {
      const league = await selectLeagueById(achievement.league_id);

      if (!league) {
        return ResponseFactory.error(t('leagueNotFound'));
      }

      if (!isPast(league.end_date)) {
        return ResponseFactory.error(t('leagueNotEnded'));
      }
    }

    try {
      const isUpdate = !!achievement_id;

      await audited(
        user,
        { ...AUDIT, id: achievement_id, values: achievement },
        () =>
          isUpdate
            ? updateAchievement(team_id, achievement_id, achievement)
            : insertAchievement({ ...achievement, team_id }),
      );

      revalidate.achievements();

      return ResponseFactory.success(t(isUpdate ? 'updated' : 'recorded'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeAchievement = achievements(
  ['delete'],
  async function remove(user, achievement_id: string) {
    const t = await getTranslations('actions.achievement');
    try {
      await audited(user, { ...AUDIT, id: achievement_id }, () =>
        deleteAchievement(user.team_id, achievement_id),
      );

      revalidate.achievements();

      return ResponseFactory.success(t('deleted'));
    } catch {
      return ResponseFactory.error(t('deleteFailed'));
    }
  },
);
