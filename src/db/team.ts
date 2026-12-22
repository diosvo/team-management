import { and, asc, eq } from 'drizzle-orm';

import { CACHE_TAG } from '@/utils/constants';

import { cached } from '@/lib/data-cache';

import db from '@/drizzle';
import {
  type InsertTeam,
  type Opponent,
  type Team,
  TeamTable,
} from '@/drizzle/schema/team';

const loadOpponents = cached(CACHE_TAG.OPPONENTS, async () =>
  db.query.TeamTable.findMany({
    columns: {
      team_id: true,
      name: true,
      email: true,
      establish_year: true,
      image: true,
      updated_at: true,
    },
    where: eq(TeamTable.is_external, true),
    orderBy: asc(TeamTable.name),
  }),
);

/** Opponents only — the club's own team is managed elsewhere. */
export async function selectTeams(): Promise<Array<Opponent>> {
  try {
    const opponents = await loadOpponents();

    return opponents.map((team) => ({
      ...team,
      updated_at: new Date(team.updated_at),
    }));
  } catch {
    return [];
  }
}

export async function selectTeam(team_id: string) {
  return await db.query.TeamTable.findFirst({
    where: eq(TeamTable.team_id, team_id),
  });
}

export async function insertTeam(team: InsertTeam) {
  const [row] = await db
    .insert(TeamTable)
    .values({ ...team, is_default: false, is_external: true })
    .returning({ team_id: TeamTable.team_id });
  return row;
}

export async function updateTeam(team_id: string, team: Partial<Team>) {
  return await db
    .update(TeamTable)
    .set(team)
    .where(
      and(eq(TeamTable.team_id, team_id), eq(TeamTable.is_external, true)),
    );
}

export async function deleteTeam(team_id: string) {
  return await db
    .delete(TeamTable)
    .where(
      and(eq(TeamTable.team_id, team_id), eq(TeamTable.is_external, true)),
    );
}
