/**
 * One-off import of the "Matches" tab of the club's tracker sheet; see
 * `matches-sheet.ts` for how it is read.
 *
 *   pnpm db:import-matches --file matches.json --team <team_id> [--apply]
 *
 * Without `--apply` it only prints the plan (dry run). With it, in one
 * transaction:
 * - each competition becomes a league (reused by name), with the club entered;
 * - opponents become external teams and venues become locations (reused by
 *   name, case-insensitive);
 * - each match is stored with the club as home team, unless one against the
 *   same opponent on the same day exists; matches with no score are skipped;
 * - a medal (🥇 🥈 🥉) becomes the league's achievement.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';

import { MatchStatus } from '@/utils/enum';

import { normalizeName } from './attendance-sheet';
import {
  type PlannedMatch,
  readMatchesTab,
  type SheetCell,
} from './matches-sheet';

import db from '../index';
import {
  AchievementTable,
  LeagueTable,
  LeagueTeamTable,
  LocationTable,
  MatchTable,
  TeamTable,
} from '../schema';

const { values: args } = parseArgs({
  options: {
    file: { type: 'string' },
    team: { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
});

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function main() {
  if (!args.file || !args.team) {
    throw new Error('Usage: --file <matches.json> --team <team_id> [--apply]');
  }
  const team_id = args.team;
  const team = await db.query.TeamTable.findFirst({
    where: eq(TeamTable.team_id, team_id),
  });
  if (!team) throw new Error(`No team ${team_id}`);

  const { rows } = JSON.parse(readFileSync(args.file, 'utf8')) as {
    rows: Array<Array<SheetCell>>;
  };
  const plan = readMatchesTab(rows);

  console.log(`Team: ${team.name}.`);
  console.log(
    args.apply ? 'Mode: APPLY' : 'Mode: dry run (pass --apply to write)',
  );

  const [leagues, opponents, locations, matches] = await Promise.all([
    db.select().from(LeagueTable),
    db.select().from(TeamTable).where(eq(TeamTable.is_external, true)),
    db.select().from(LocationTable),
    db
      .select({ away_team: MatchTable.away_team, date: MatchTable.date })
      .from(MatchTable)
      .where(eq(MatchTable.home_team, team_id)),
  ]);

  const byName = <T>(items: Array<T>, name: (item: T) => string) =>
    new Map(items.map((item) => [normalizeName(name(item)), item]));
  const leagueIds = new Map(
    [...byName(leagues, (l) => l.name)].map(([k, l]) => [k, l.league_id]),
  );
  const opponentIds = new Map(
    [...byName(opponents, (t) => t.name)].map(([k, t]) => [k, t.team_id]),
  );
  const locationIds = new Map(
    [...byName(locations, (l) => l.name)].map(([k, l]) => [k, l.location_id]),
  );
  const played = new Set(matches.map((m) => `${m.away_team}|${m.date}`));

  const all = [...plan.leagues.flatMap((l) => l.matches), ...plan.friendlies];
  const scored = all.filter((m) => m.score);
  const newOpponents = [...new Set(scored.map((m) => m.opponent))].filter(
    (name) => !opponentIds.has(normalizeName(name)),
  );
  const newLocations = [
    ...new Set(scored.flatMap((m) => (m.location ? [m.location.name] : []))),
  ].filter((name) => !locationIds.has(normalizeName(name)));

  console.log('\nLeagues:');
  for (const l of plan.leagues) {
    const known = leagueIds.has(normalizeName(l.name));
    console.log(
      `  ${known ? '=' : '+'} ${l.name} (${l.start_date} → ${l.end_date}), ${l.matches.length} matches${l.medal ? `, medal: ${l.medal}` : ''}`,
    );
  }
  console.log(`Friendlies: ${plan.friendlies.length}`);
  console.log(
    `\nNew opponents (${newOpponents.length}): ${newOpponents.join(', ') || '-'}`,
  );
  console.log(
    `New locations (${newLocations.length}): ${newLocations.join(', ') || '-'}`,
  );
  console.log(`Matches with a score: ${scored.length} of ${all.length}`);
  if (plan.warnings.length) {
    console.log('\nWarnings:');
    plan.warnings.forEach((w) => console.log(`  ! ${w}`));
  }

  if (!args.apply) return;

  await db.transaction(async (tx) => {
    let created = 0;
    let skipped = 0;

    const opponentId = async (name: string) => {
      const key = normalizeName(name);
      if (!opponentIds.has(key)) {
        const [row] = await tx
          .insert(TeamTable)
          .values({ name, is_default: false, is_external: true })
          .returning({ id: TeamTable.team_id });
        opponentIds.set(key, row!.id);
      }
      return opponentIds.get(key)!;
    };

    const locationId = async (location: PlannedMatch['location']) => {
      if (!location) return null;
      const key = normalizeName(location.name);
      if (!locationIds.has(key)) {
        const [row] = await tx
          .insert(LocationTable)
          .values({
            name: location.name,
            address: location.address ?? location.name,
          })
          .returning({ id: LocationTable.location_id });
        locationIds.set(key, row!.id);
      }
      return locationIds.get(key)!;
    };

    const insertMatch = async (m: PlannedMatch, league_id: string | null) => {
      if (!m.score) return;
      const away_team = await opponentId(m.opponent);
      if (played.has(`${away_team}|${m.date}`)) {
        skipped++;
        return;
      }
      await tx.insert(MatchTable).values({
        is_5x5: m.is_5x5,
        league_id,
        location_id: await locationId(m.location),
        home_team: team_id,
        away_team,
        date: m.date,
        time: m.time,
        status: MatchStatus.COMPLETED,
        home_team_score: m.score.ours,
        away_team_score: m.score.theirs,
      });
      played.add(`${away_team}|${m.date}`);
      created++;
    };

    for (const l of plan.leagues) {
      const league_id = await leagueId(tx, l, leagueIds);
      await tx
        .insert(LeagueTeamTable)
        .values({ league_id, team_id })
        .onConflictDoNothing();
      for (const m of l.matches) await insertMatch(m, league_id);
      if (l.medal) {
        await tx
          .insert(AchievementTable)
          .values({ team_id, league_id, type: l.medal, year: l.year })
          .onConflictDoNothing();
      }
    }
    for (const m of plan.friendlies) await insertMatch(m, null);

    console.log(`\nWrote ${created} matches (${skipped} already existed).`);
  });
}

async function leagueId(
  tx: Tx,
  league: ReturnType<typeof readMatchesTab>['leagues'][number],
  ids: Map<string, string>,
) {
  const key = normalizeName(league.name);
  if (!ids.has(key)) {
    const [row] = await tx
      .insert(LeagueTable)
      .values({
        name: league.name,
        start_date: league.start_date,
        end_date: league.end_date,
      })
      .returning({ id: LeagueTable.league_id });
    ids.set(key, row!.id);
  }
  return ids.get(key)!;
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌', err instanceof Error ? err.message : err);
    process.exit(1);
  });
