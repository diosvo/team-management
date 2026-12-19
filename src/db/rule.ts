import { eq } from 'drizzle-orm';

import db from '@/drizzle';
import { type NullishTeamRule, TeamTable } from '@/drizzle/schema/team';

/** Rules live on `team.rule_content`; `rule_updated_at` tracks rule edits only. */
export async function selectRule(team_id: string): Promise<NullishTeamRule> {
  try {
    const team = await db.query.TeamTable.findFirst({
      columns: { rule_content: true, rule_updated_at: true },
      where: eq(TeamTable.team_id, team_id),
    });

    return team ?? null;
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
