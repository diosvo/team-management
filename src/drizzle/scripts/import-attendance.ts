/**
 * One-off import of the club's attendance spreadsheet; see `attendance-sheet.ts`
 * for how the sheet is read.
 *
 *   pnpm db:import-attendance --file sheet.json --team <team_id> [--until YYYY-MM-DD]
 *     [--names names.json] [--start 18:00 --end 20:00] [--apply]
 *
 * Without `--apply` it only prints the plan (dry run). With it, everything is
 * written in one transaction:
 * - a `completed` training session for each sheet date the team has none on,
 *   timed from the team's active session template (or `--start`/`--end`);
 * - one attendance row per player per session; rows already there are kept;
 * - players marked inactive get `state = inactive` and their open stint closed
 *   on that date, like the member form does.
 *
 * `--names` is a JSON object mapping sheet names to user ids, for names the
 * automatic match gets wrong or misses.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { and, asc, eq, gte, isNull, lte, ne } from 'drizzle-orm';

import { SessionStatus, SessionType, UserState } from '@/utils/enum';

import {
  absenceRates,
  matchName,
  readAttendanceTab,
  type SheetTab,
  type TabPlan,
} from './attendance-sheet';

import db from '../index';
import {
  AttendanceTable,
  PlayerTable,
  SessionTemplateTable,
  TeamTable,
  TrainingSessionTable,
  UserTable,
  UserTeamTable,
} from '../schema';

const { values: args } = parseArgs({
  options: {
    file: { type: 'string' },
    team: { type: 'string' },
    until: { type: 'string' },
    names: { type: 'string' },
    start: { type: 'string' },
    end: { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
});

const today = new Date().toISOString().slice(0, 10);

async function main() {
  if (!args.file || !args.team) {
    throw new Error('Usage: --file <sheet.json> --team <team_id> [--apply]');
  }
  const until = args.until ?? today;
  const team_id = args.team;

  const team = await db.query.TeamTable.findFirst({
    where: eq(TeamTable.team_id, team_id),
  });
  if (!team) throw new Error(`No team ${team_id}`);

  const sheet = JSON.parse(readFileSync(args.file, 'utf8')) as {
    tabs: Array<SheetTab>;
  };
  const plans: Array<TabPlan> = sheet.tabs
    .map((tab) => readAttendanceTab(tab, until))
    .sort((a, b) => a.year - b.year);

  console.log(`Team: ${team.name}. Dates up to ${until}.`);
  console.log(
    args.apply ? 'Mode: APPLY' : 'Mode: dry run (pass --apply to write)',
  );

  // --- Players ---------------------------------------------------------------
  const members = await db
    .selectDistinct({
      id: UserTable.id,
      name: UserTable.name,
      state: UserTable.state,
      is_player: PlayerTable.id,
    })
    .from(UserTeamTable)
    .innerJoin(UserTable, eq(UserTable.id, UserTeamTable.user_id))
    .leftJoin(PlayerTable, eq(PlayerTable.id, UserTable.id))
    .where(eq(UserTeamTable.team_id, team_id));

  const overrides: Record<string, string> = args.names
    ? JSON.parse(readFileSync(args.names, 'utf8'))
    : {};

  const sheetNames = [
    ...new Set(plans.flatMap((p) => p.players.map((pl) => pl.name))),
  ];
  const matched = new Map<string, (typeof members)[number]>();

  console.log('\nName matches:');
  for (const name of sheetNames) {
    const override = overrides[name];
    const { user, candidates } = override
      ? { user: members.find((m) => m.id === override) ?? null, candidates: [] }
      : matchName(name, members);

    if (user && !user.is_player) {
      console.log(`  ✗ ${name} → ${user.name} is not a player; skipped`);
    } else if (user) {
      matched.set(name, user);
      console.log(
        `  ✓ ${name} → ${user.name} (${user.id})${override ? ' [--names]' : ''}`,
      );
    } else {
      const hint = candidates.length
        ? `several matches: ${candidates.map((c) => c.name).join(', ')}`
        : 'no match';
      console.log(`  ✗ ${name}: ${hint}; skipped (add it to --names)`);
    }
  }

  // --- Sessions --------------------------------------------------------------
  const allDates = [...new Set(plans.flatMap((p) => p.dates))].sort();
  if (allDates.length === 0) throw new Error('No dates in the sheet');

  const existing = await db
    .select({
      session_id: TrainingSessionTable.session_id,
      date: TrainingSessionTable.date,
    })
    .from(TrainingSessionTable)
    .where(
      and(
        eq(TrainingSessionTable.team_id, team_id),
        eq(TrainingSessionTable.type, SessionType.TRAINING),
        ne(TrainingSessionTable.status, SessionStatus.CANCELLED),
        gte(TrainingSessionTable.date, allDates[0]!),
        lte(TrainingSessionTable.date, allDates.at(-1)!),
      ),
    )
    .orderBy(asc(TrainingSessionTable.start_time));

  const sessionByDate = new Map<string, string>();
  for (const s of existing) {
    if (!sessionByDate.has(s.date)) sessionByDate.set(s.date, s.session_id);
  }
  const missing = allDates.filter((d) => !sessionByDate.has(d));

  const template = await db.query.SessionTemplateTable.findFirst({
    where: and(
      eq(SessionTemplateTable.team_id, team_id),
      eq(SessionTemplateTable.is_active, true),
      eq(SessionTemplateTable.type, SessionType.TRAINING),
    ),
  });
  const start_time = args.start ?? template?.start_time;
  const end_time = args.end ?? template?.end_time;

  console.log(
    `\nSessions: ${allDates.length} sheet dates, ${allDates.length - missing.length} already in the app, ${missing.length} to create`,
  );
  if (missing.length) {
    console.log(
      `  Times: ${start_time ?? '?'}–${end_time ?? '?'}${template ? ` from template "${template.name}"` : ''}`,
    );
  }
  if (missing.length && (!start_time || !end_time)) {
    throw new Error('No active training template; pass --start and --end');
  }

  // --- Attendance and departures --------------------------------------------
  type Row = typeof AttendanceTable.$inferInsert;
  const rows: Array<Row> = [];
  const departures = new Map<string, { date: string; name: string }>();

  for (const plan of plans) {
    for (const player of plan.players) {
      const user = matched.get(player.name);
      if (!user) continue;
      for (const r of player.records) {
        rows.push({
          player_id: user.id,
          date: r.date,
          status: r.status,
          reason: r.reason,
        });
      }
      // A later tab without a mark means they came back; keep the latest word.
      if (player.inactive_from) {
        departures.set(user.id, {
          date: player.inactive_from,
          name: player.name,
        });
      } else {
        departures.delete(user.id);
      }
    }
  }

  const count = (s: string) => rows.filter((r) => r.status === s).length;
  console.log(
    `\nAttendance: ${rows.length} rows (${count('on_time')} on time, ${count('absent')} absent, ${count('late')} late); existing rows are kept`,
  );

  console.log('\nMarked inactive:');
  for (const [id, { date, name }] of departures) {
    const user = members.find((m) => m.id === id)!;
    const already = user.state === UserState.INACTIVE;
    console.log(
      `  ${name} from ${date}${already ? ' (already inactive; unchanged)' : ''}`,
    );
  }

  for (const plan of plans) {
    const { players, team } = absenceRates(plan);
    console.log(
      `\n${plan.title} absence rate (absences / sessions on the team):`,
    );
    for (const p of [...players, team]) {
      console.log(
        `  ${p.name.padEnd(24)} ${String(p.absences).padStart(4)} / ${String(p.sessions).padEnd(4)} ${p.rate.toFixed(2).padStart(6)}%`,
      );
    }
  }

  for (const plan of plans) {
    if (plan.off_list.length) {
      console.log(
        `\n${plan.title} OFF list (no dates, not changed): ${plan.off_list.join(', ')}`,
      );
    }
    if (plan.warnings.length) {
      console.log(`\n${plan.title} warnings:`);
      plan.warnings.forEach((w) => console.log(`  ! ${w}`));
    }
  }

  if (!args.apply) return;

  // --- Write -----------------------------------------------------------------
  await db.transaction(async (tx) => {
    if (missing.length) {
      const created = await tx
        .insert(TrainingSessionTable)
        .values(
          missing.map((date) => ({
            team_id,
            date,
            start_time: start_time!,
            end_time: end_time!,
            type: SessionType.TRAINING,
            status: SessionStatus.COMPLETED,
            template_id: template?.template_id,
            location_id: template?.location_id,
            notes: 'Imported from attendance sheet',
          })),
        )
        .returning({
          session_id: TrainingSessionTable.session_id,
          date: TrainingSessionTable.date,
        });
      created.forEach((s) => sessionByDate.set(s.date, s.session_id));
    }

    const values = rows.map((r) => ({
      ...r,
      session_id: sessionByDate.get(r.date)!,
    }));
    let inserted = 0;
    for (let i = 0; i < values.length; i += 500) {
      const result = await tx
        .insert(AttendanceTable)
        .values(values.slice(i, i + 500))
        .onConflictDoNothing()
        .returning({ id: AttendanceTable.attendance_id });
      inserted += result.length;
    }
    console.log(
      `\nWrote ${inserted} attendance rows (${values.length - inserted} already existed).`,
    );

    const leaving = [...departures].filter(
      ([id]) => members.find((m) => m.id === id)?.state !== UserState.INACTIVE,
    );
    for (const [user_id, { date }] of leaving) {
      await tx
        .update(UserTable)
        .set({ state: UserState.INACTIVE })
        .where(eq(UserTable.id, user_id));
      await tx
        .update(UserTeamTable)
        .set({ leave_date: date })
        .where(
          and(
            eq(UserTeamTable.user_id, user_id),
            eq(UserTeamTable.team_id, team_id),
            isNull(UserTeamTable.leave_date),
            lte(UserTeamTable.join_date, date),
          ),
        );
    }
    console.log(`Marked ${leaving.length} players inactive.`);
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌', err instanceof Error ? err.message : err);
    process.exit(1);
  });
