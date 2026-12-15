/** Shared by the sheet import scripts; see `import-users.ts` for the order. */
import { eq } from 'drizzle-orm';

import db from '../index';
import { TeamTable } from '../schema';

/** The team named by `--team`, or the club's default team. */
export async function resolveTeam(team_id?: string) {
  const team = await db.query.TeamTable.findFirst({
    where: team_id
      ? eq(TeamTable.team_id, team_id)
      : eq(TeamTable.is_default, true),
  });
  if (!team) {
    throw new Error(
      team_id ? `No team ${team_id}` : 'No default team; pass --team',
    );
  }
  return team;
}

/** Ends the process with the script's outcome. */
export function run(main: () => Promise<void>) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
