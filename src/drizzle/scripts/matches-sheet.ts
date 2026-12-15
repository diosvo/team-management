/**
 * Reads the "Matches" tab of the club's tracker sheet into a plan of leagues,
 * matches and medals. Pure: no database.
 *
 * Tab layout:
 * - A section header row names a competition ("5x5 Ocean", "🥉 3x3 Ocean");
 *   "Friendly Matches" starts the friendlies, which belong to no league.
 * - A medal emoji in the header means the club won it: 🥇 champion,
 *   🥈 runner-up, 🥉 third place.
 * - Match rows: date (+ time), opponent, location (its note is the address),
 *   result W/L/D, then two scores.
 *
 * The app stores the club as the home team, so `home_team_score` is always
 * the club's. The sheet's two score columns aren't in a fixed order, so the
 * result decides which score is ours.
 */

export type SheetCell = { v?: string; note?: string };

export type Medal = 'champion' | 'runner_up' | 'third_place';

export type PlannedMatch = {
  row: number;
  date: string;
  time: string;
  opponent: string;
  location: { name: string; address: string | null } | null;
  is_5x5: boolean;
  result: 'W' | 'L' | 'D';
  /** Null when the sheet has a result but no score. */
  score: { ours: number; theirs: number } | null;
};

export type PlannedLeague = {
  /** Unique: a name that repeats across years gets the year appended. */
  name: string;
  start_date: string;
  end_date: string;
  year: number;
  medal: Medal | null;
  matches: Array<PlannedMatch>;
};

export type MatchesPlan = {
  leagues: Array<PlannedLeague>;
  friendlies: Array<PlannedMatch>;
  warnings: Array<string>;
};

const MEDALS: Record<string, Medal> = {
  '🥇': 'champion',
  '🥈': 'runner_up',
  '🥉': 'third_place',
};

const pad = (n: number) => String(n).padStart(2, '0');

const text = (cell?: SheetCell) => (cell?.v ?? '').trim();

/**
 * Accepts "12/12/2026 17:20:00", "21/04/2026 18:30" and "19:30 14/3/2025";
 * dates are day/month/year.
 */
export function parseDateTime(value: string) {
  const date = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const time = value.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!date) return null;

  const [d, m, y] = date.slice(1).map(Number) as [number, number, number];
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;

  return {
    date: `${y}-${pad(m)}-${pad(d)}`,
    time: time ? `${pad(Number(time[1]))}:${time[2]}:00` : '00:00:00',
  };
}

function readHeader(label: string) {
  const medal = Object.entries(MEDALS).find(([icon]) => label.includes(icon));
  const name = label.replace(/[🥇🥈🥉]/gu, '').trim();
  return {
    name,
    medal: medal?.[1] ?? null,
    friendly: /friendly/i.test(name),
    is_5x5: !/3x3/i.test(name),
  };
}

export function readMatchesTab(rows: Array<Array<SheetCell>>): MatchesPlan {
  const warnings: Array<string> = [];
  const sections: Array<
    ReturnType<typeof readHeader> & { matches: Array<PlannedMatch> }
  > = [];

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const first = text(row[0]);
    if (!first) continue;

    const when = parseDateTime(first);
    if (!when) {
      // Title and column-header rows have more than one cell or no section yet.
      if (row.filter((c) => text(c)).length === 1 && r > 0) {
        sections.push({ ...readHeader(first), matches: [] });
      }
      continue;
    }

    const section = sections.at(-1);
    if (!section) {
      warnings.push(`Row ${r + 1}: match before any section; skipped`);
      continue;
    }

    const opponent = text(row[1]);
    const result = text(row[3]).toUpperCase();
    if (!opponent || !['W', 'L', 'D'].includes(result)) {
      warnings.push(`Row ${r + 1}: missing opponent or result; skipped`);
      continue;
    }

    const locationName = text(row[2]);
    const a = Number(text(row[4]));
    const b = Number(text(row[5]));
    const hasScore = text(row[4]) !== '' && text(row[5]) !== '';

    let score: PlannedMatch['score'] = null;
    if (hasScore && Number.isInteger(a) && Number.isInteger(b)) {
      const [high, low] = [Math.max(a, b), Math.min(a, b)];
      score =
        result === 'W'
          ? { ours: high, theirs: low }
          : result === 'L'
            ? { ours: low, theirs: high }
            : { ours: a, theirs: b };
      if (result === 'D' ? a !== b : a === b) {
        warnings.push(
          `Row ${r + 1}: result ${result} doesn't fit ${a}-${b}; skipped`,
        );
        continue;
      }
    } else {
      warnings.push(
        `Row ${r + 1}: ${opponent} (${when.date}) has a result but no score`,
      );
    }

    section.matches.push({
      row: r + 1,
      ...when,
      opponent,
      location: locationName
        ? { name: locationName, address: row[2]?.note?.trim() || null }
        : null,
      is_5x5: section.is_5x5,
      result: result as PlannedMatch['result'],
      score,
    });
  }

  const friendlies = sections
    .filter((s) => s.friendly)
    .flatMap((s) => s.matches);

  const leagues: Array<PlannedLeague> = sections
    .filter((s) => !s.friendly && s.matches.length > 0)
    .map((s) => {
      const dates = s.matches.map((m) => m.date).sort();
      return {
        name: s.name,
        start_date: dates[0]!,
        end_date: dates.at(-1)!,
        year: Number(dates.at(-1)!.slice(0, 4)),
        medal: s.medal,
        matches: s.matches,
      };
    });

  // League names are unique in the app; tell repeats apart by year.
  const repeated = new Set(
    leagues
      .map((l) => l.name)
      .filter((name, i, names) => names.indexOf(name) !== i),
  );
  for (const league of leagues) {
    if (repeated.has(league.name))
      league.name = `${league.name} ${league.year}`;
  }

  for (const s of sections) {
    if (!s.friendly && s.matches.length === 0) {
      warnings.push(`Section "${s.name}" has no matches; skipped`);
    }
  }

  return { leagues, friendlies, warnings };
}
