'use server';

import { forbidden } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { omit } from 'es-toolkit';

import { AuditVerb, MatchStatus, Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited, recordAudit, toChanges } from '@/lib/audit';
import type { MatchSearchParams } from '@/lib/nuqs';

import {
  deleteMatch,
  insertMatch,
  selectMatches,
  selectMatchOwnership,
  selectMatchPlayerStats,
  selectPlayedMatches,
  updateMatch,
  upsertMatchPlayerStats,
} from '@/db/match';
import { getDbErrorMessage } from '@/db/pg-error';
import { selectTeamPlayerIds } from '@/db/player';
import { MatchTable } from '@/drizzle/schema';
import {
  SaveMatchPlayerStatsSchema,
  type SaveMatchPlayerStatsValues,
  UpsertMatchSchema,
  type UpsertMatchSchemaValues,
} from '@/schemas/match';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const matches = withResource(Resource.MATCHES);

const AUDIT = {
  resource: Resource.MATCHES,
  table: MatchTable,
  column: MatchTable.match_id,
};

export const getMatches = withAuth(
  async ({ team_id }, params: MatchSearchParams) =>
    await selectMatches({ ...params, team_id }),
);

export const upsertMatch = matches(
  ['create', 'edit'],
  async function upsert(
    user,
    match_id: string,
    values: UpsertMatchSchemaValues,
  ) {
    const parsed = UpsertMatchSchema.safeParse(values);
    if (!parsed.success) return await invalidInput();
    const match = parsed.data;

    const t = await getTranslations('actions.match');
    const extended = { ...match, home_team: user.team_id };

    try {
      await audited(user, { ...AUDIT, id: match_id, values: extended }, () =>
        match_id ? updateMatch(match_id, match) : insertMatch(extended),
      );

      revalidate.matches();

      return ResponseFactory.success(t(match_id ? 'updated' : 'added'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeMatch = matches(
  ['delete'],
  async function remove(user, match_id: string) {
    const t = await getTranslations('actions.match');
    try {
      await audited(user, { ...AUDIT, id: match_id }, () =>
        deleteMatch(match_id),
      );

      revalidate.matches();

      return ResponseFactory.success(t('deleted'));
    } catch {
      return ResponseFactory.error(t('deleteFailed'));
    }
  },
);

//#region Player stats (box score)

export const canEditMatchStats = matches(
  ['edit'],
  async () => true,
  false, // a check, not a write
);

export const getPlayedMatches = matches(
  ['view'],
  async ({ team_id }) => await selectPlayedMatches(team_id),
);

export const getMatchPlayerStats = matches(
  ['view'],
  async ({ team_id }, match_id: string) => {
    // Only our own matches: the id comes from the URL.
    const match = await selectMatchOwnership(match_id);
    if (match?.home_team !== team_id) forbidden();
    return await selectMatchPlayerStats(match_id, team_id);
  },
);

export const saveMatchPlayerStats = matches(
  ['edit'],
  async function save(user, values: SaveMatchPlayerStatsValues) {
    const { team_id } = user;
    const t = await getTranslations('actions.match');
    const parsed = SaveMatchPlayerStatsSchema.safeParse(values);
    if (!parsed.success) {
      return ResponseFactory.error(t('boxScoreInvalid'));
    }

    const { match_id, rows, removed_player_ids } = parsed.data;

    const submitted = [
      ...new Set([
        ...rows.map(({ player_id }) => player_id),
        ...removed_player_ids,
      ]),
    ];
    // The match and every player must belong to the caller's team.
    const [match, allowedIds] = await Promise.all([
      selectMatchOwnership(match_id),
      selectTeamPlayerIds(team_id, submitted),
    ]);
    if (match?.home_team !== team_id) forbidden();

    // An unplayed or cancelled fixture has no box score to record.
    if (match.status !== MatchStatus.COMPLETED) {
      return ResponseFactory.error(t('boxScoreNotCompleted'));
    }

    const allowed = new Set(allowedIds);
    if (submitted.some((id) => !allowed.has(id))) forbidden();

    try {
      const current = await selectMatchPlayerStats(match_id, team_id);
      await upsertMatchPlayerStats(match_id, team_id, rows, removed_player_ids);

      // Stats keyed by player; a removed player becomes `null`.
      const before = Object.fromEntries(
        current
          .filter(({ player_id }) => allowed.has(player_id))
          .map((row) => [
            row.player_id,
            omit(row, ['player_id', 'player_name']),
          ]),
      );
      const after = Object.fromEntries([
        ...removed_player_ids.map((id) => [id, null]),
        ...rows.map((row) => [row.player_id, omit(row, ['player_id'])]),
      ]);
      await recordAudit(user, {
        resource: Resource.MATCHES,
        action: AuditVerb.STATS_SAVE,
        target_id: match_id,
        changes: toChanges(before, after),
      });

      revalidate.matchStats();

      return ResponseFactory.success(
        t('boxScoreSaved', { count: rows.length }),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

//#endregion
