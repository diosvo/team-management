import { eq } from 'drizzle-orm';

import { CACHE_TAG } from '@/utils/constants';

import { cached } from '@/lib/data-cache';

import db from '@/drizzle';
import {
  type NullishTeamRule,
  type TeamRule,
  TeamTable,
} from '@/drizzle/schema/team';

async function loadRule(team_id: string): Promise<Nullable<TeamRule>> {
  const team = await db.query.TeamTable.findFirst({
    columns: { rule_content: true, rule_updated_at: true },
    where: eq(TeamTable.team_id, team_id),
  });

  return team ?? null;
}

const loadCachedRule = cached(CACHE_TAG.RULE, loadRule);

/**
 * Always reads the database: writes and the audit log need the exact version.
 * - Rules live on `team.rule_content`; `rule_updated_at` tracks rule edits only.
 */
export async function selectRule(team_id: string): Promise<NullishTeamRule> {
  try {
    return await loadRule(team_id);
  } catch {
    return null;
  }
}

/** The rule from the cache, for showing it. */
export async function selectCachedRule(
  team_id: string,
): Promise<NullishTeamRule> {
  try {
    const rule = await loadCachedRule(team_id);
    if (!rule) return null;

    const { rule_content, rule_updated_at } = rule;
    return {
      rule_content,
      // A string once it has been through the cache
      rule_updated_at: rule_updated_at ? new Date(rule_updated_at) : null,
    };
  } catch {
    return null;
  }
}

export async function updateRule(team_id: string, content: string) {
  return await db
    .update(TeamTable)
    .set({ rule_content: content, rule_updated_at: new Date() })
    .where(eq(TeamTable.team_id, team_id));
}
