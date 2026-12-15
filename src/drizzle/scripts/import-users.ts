/**
 * Step 1 of the sheet import: add the players the attendance sheet names but
 * the app doesn't have yet. Run the steps in order, each first without
 * `--apply` to read the dry run:
 *
 *   1. pnpm db:import-users      --file sgr-attendance-sheet.json
 *   2. pnpm db:import-attendance --file sgr-attendance-sheet.json
 *   3. pnpm db:import-matches    --file sgr-matches-sheet.json
 *
 * All take `--team <team_id>` (default: the club's default team), `--names
 * names.json` (sheet name → user id, steps 1-2) and `--apply`.
 *
 * Each new member is created the way "Add member" does without an email: a
 * placeholder email (shown as "No email"), role player, a player row and a
 * membership stint. The stint opens on their first session in the sheet, or
 * on the club's founding date when that is the sheet's very first session
 * (they were already on the team). Players the sheet marks inactive are
 * created inactive with the stint closed on that date. Names under "OFF"
 * carry no dates, so they are only listed.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { generateId } from 'better-auth';
import { eq } from 'drizzle-orm';

import { ESTABLISHED_DATE } from '@/utils/constants';
import { placeholderEmail } from '@/utils/email';
import { UserRole, UserState } from '@/utils/enum';

import {
  matchName,
  planMembers,
  type PlannedMember,
  readAttendanceTab,
  type SheetTab,
} from './attendance-sheet';
import { resolveTeam, run } from './import-utils';

import db from '../index';
import { PlayerTable, UserTable, UserTeamTable } from '../schema';

const { values: args } = parseArgs({
  options: {
    file: { type: 'string' },
    team: { type: 'string' },
    names: { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
});

async function main() {
  if (!args.file) {
    throw new Error('Usage: --file <sheet.json> [--team <team_id>] [--apply]');
  }
  const team = await resolveTeam(args.team);
  const team_id = team.team_id;
  const today = new Date().toISOString().slice(0, 10);

  const sheet = JSON.parse(readFileSync(args.file, 'utf8')) as {
    tabs: Array<SheetTab>;
  };
  const plans = sheet.tabs.map((tab) => readAttendanceTab(tab, today));
  const firstSession = plans.flatMap((p) => p.dates).sort()[0];
  const overrides: Record<string, string> = args.names
    ? JSON.parse(readFileSync(args.names, 'utf8'))
    : {};

  const existing = await db
    .selectDistinct({ id: UserTable.id, name: UserTable.name })
    .from(UserTeamTable)
    .innerJoin(UserTable, eq(UserTable.id, UserTeamTable.user_id))
    .where(eq(UserTeamTable.team_id, team_id));

  console.log(`Team: ${team.name}.`);
  console.log(
    args.apply ? 'Mode: APPLY' : 'Mode: dry run (pass --apply to write)',
  );

  const toCreate: Array<PlannedMember & { join_date: string }> = [];
  const ambiguous: Array<string> = [];
  console.log('\nMembers:');
  for (const member of planMembers(plans)) {
    const override = overrides[member.name];
    const { user, candidates } = override
      ? {
          user: existing.find((u) => u.id === override) ?? null,
          candidates: [],
        }
      : matchName(member.name, existing);

    if (user) {
      console.log(`  = ${member.name} → ${user.name} (already in the app)`);
    } else if (candidates.length > 1) {
      ambiguous.push(member.name);
      console.log(
        `  ? ${member.name}: several matches (${candidates.map((c) => c.name).join(', ')}); not created, add it to --names`,
      );
    } else {
      const join_date =
        member.first_date === firstSession
          ? ESTABLISHED_DATE
          : member.first_date;
      toCreate.push({ ...member, join_date });
      console.log(
        `  + ${member.name}: joins ${join_date}${member.inactive_from ? `, inactive from ${member.inactive_from}` : ', active'}`,
      );
    }
  }

  const named = new Set(plans.flatMap((p) => p.players.map((pl) => pl.name)));
  const offList = [...new Set(plans.flatMap((p) => p.off_list))].filter(
    (name) => !named.has(name),
  );
  if (offList.length) {
    console.log(`\nOFF list (no dates, not created): ${offList.join(', ')}`);
  }
  console.log(
    `\n${toCreate.length} to create, ${ambiguous.length} need --names.`,
  );

  if (!args.apply || toCreate.length === 0) return;

  await db.transaction(async (tx) => {
    for (const member of toCreate) {
      const id = generateId();
      await tx.insert(UserTable).values({
        id,
        name: member.name,
        email: placeholderEmail(),
        emailVerified: false,
        team_id,
        role: UserRole.PLAYER,
        state: member.inactive_from ? UserState.INACTIVE : UserState.ACTIVE,
      });
      await tx.insert(UserTeamTable).values({
        user_id: id,
        team_id,
        join_date: member.join_date,
        leave_date: member.inactive_from,
      });
      await tx.insert(PlayerTable).values({ id });
    }
  });
  console.log(`Created ${toCreate.length} members.`);
}

run(main);
