/**
 * Reads the club's attendance spreadsheet ("[SGR] Data Tracker", one tab per
 * year) into a plan of attendance rows and departures. Pure: no database.
 *
 * Tab layout:
 * - Row 1: month labels, each over the first column of its month.
 * - Row 2: day of month for each training session, then a `/ m` summary
 *   column closing each month.
 * - Row 3: `/ team` totals (ignored).
 * - Then one row per player until a blank row; after it an `OFF` row lists
 *   former players without dates.
 *
 * Cell meaning:
 * - `x`: absent that day; the cell note is the reason.
 * - blank: attended. A blank cell with a note (other than "late") is left
 *   out and reported, since a note there means they missed it.
 * - light red fill or `OFF`: inactive from that date on.
 * - grey fill: not on the team yet at that date; they joined after the
 *   last grey cell in their row.
 * - a month whose `/ m` cell is blank: not on the team that month.
 */

export type SheetCell = {
  v?: string;
  bg?: 'red' | 'grey' | 'other';
  note?: string;
};

export type SheetTab = {
  title: string;
  year: number;
  rows: Array<Array<SheetCell>>;
};

export type PlannedStatus = 'on_time' | 'absent' | 'late';

export type PlannedRecord = {
  date: string;
  status: PlannedStatus;
  reason: string | null;
};

export type PlayerPlan = {
  name: string;
  records: Array<PlannedRecord>;
  /** First date marked inactive (red fill or `OFF`), if any. */
  inactive_from: string | null;
};

export type TabPlan = {
  title: string;
  year: number;
  /** Every training date in the tab, sorted, up to `until`. */
  dates: Array<string>;
  players: Array<PlayerPlan>;
  /** Names listed under `OFF`, with no dates. */
  off_list: Array<string>;
  warnings: Array<string>;
};

type DateColumn = { col: number; month: number; date: string };

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

/** Column for `reason` is `varchar(128)`. */
const REASON_MAX = 128;

const SUMMARY = '/ m';

const text = (cell?: SheetCell) => (cell?.v ?? '').trim();

const pad = (n: number) => String(n).padStart(2, '0');

function monthIndex(label: string) {
  return MONTHS.indexOf(label.trim().slice(0, 3).toLowerCase());
}

function columnName(col: number) {
  let name = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

/** Date columns and, per month, the `/ m` summary column. */
function readColumns(tab: SheetTab, warnings: Array<string>) {
  const [labels = [], days = []] = tab.rows;
  const dates: Array<DateColumn> = [];
  const summaries = new Map<number, number>();
  let month = -1;

  for (let col = 2; col < days.length; col++) {
    const label = text(labels[col]);
    if (label) {
      month = monthIndex(label);
      if (month < 0)
        warnings.push(`Unknown month "${label}" at ${columnName(col)}1`);
    }

    const day = text(days[col]);
    if (!day || month < 0) continue;

    if (day === SUMMARY) {
      summaries.set(month, col);
      continue;
    }

    const n = Number(day);
    if (!Number.isInteger(n) || n < 1 || n > 31) {
      warnings.push(`Unreadable date "${day}" at ${columnName(col)}2`);
      continue;
    }

    dates.push({
      col,
      month,
      date: `${tab.year}-${pad(month + 1)}-${pad(n)}`,
    });
  }

  return { dates, summaries };
}

function isInactiveMark(cell?: SheetCell) {
  return cell?.bg === 'red' || text(cell).toUpperCase() === 'OFF';
}

function readPlayer(
  tab: SheetTab,
  row: Array<SheetCell>,
  r: number,
  columns: ReturnType<typeof readColumns>,
  until: string,
  warnings: Array<string>,
): PlayerPlan {
  const name = text(row[0]);
  const { dates, summaries } = columns;
  const records: Array<PlannedRecord> = [];
  let inactive_from: string | null = null;

  // Everything up to the last grey cell is before they joined.
  const lastGrey = [...dates]
    .reverse()
    .find(
      ({ col }) => row[col]?.bg === 'grey' && !isInactiveMark(row[col]),
    )?.date;

  for (const { col, month, date } of dates) {
    const cell = row[col];
    const at = `${columnName(col)}${r + 1}`;

    if (inactive_from || date > until) continue;
    if (isInactiveMark(cell)) {
      inactive_from = date;
      continue;
    }

    const summary = summaries.get(month);
    const counted = summary !== undefined && text(row[summary]) !== '';
    if ((lastGrey && date <= lastGrey) || !counted) {
      if (text(cell))
        warnings.push(
          `${name}: "${text(cell)}" at ${at} in a month they weren't on the team; skipped`,
        );
      continue;
    }

    const value = text(cell).toLowerCase();
    const note = cell?.note?.trim() || null;

    if (value === 'x') {
      records.push({
        date,
        status: 'absent',
        reason: note ? note.slice(0, REASON_MAX) : null,
      });
    } else if (value === '') {
      if (!note) {
        records.push({ date, status: 'on_time', reason: null });
      } else if (/\blate\b/i.test(note)) {
        records.push({ date, status: 'late', reason: null });
      } else {
        warnings.push(
          `${name}: note "${note}" on an unmarked cell at ${at}; left out`,
        );
      }
    } else {
      warnings.push(
        `${name}: unexpected value "${text(cell)}" at ${at}; skipped`,
      );
    }
  }

  // A row that just stops without a red/OFF mark is worth a look.
  const lastDate = [...dates].reverse().find(({ date }) => date <= until)?.date;
  const lastMonth = (date?: string) => date?.slice(0, 7);
  if (
    !inactive_from &&
    records.length > 0 &&
    lastMonth(records.at(-1)?.date) !== lastMonth(lastDate)
  ) {
    warnings.push(
      `${name}: no data after ${lastMonth(records.at(-1)?.date)} and no inactive mark; not marked inactive`,
    );
  }

  // Cross-check absences against the sheet's own monthly totals.
  for (const [month, col] of summaries) {
    const expected = Number(text(row[col]));
    if (!text(row[col]) || !Number.isFinite(expected)) continue;
    const prefix = `${tab.year}-${pad(month + 1)}-`;
    const monthDates = dates.filter((d) => d.month === month);
    // Totals include dates after `until` and after a departure; only check
    // months fully covered.
    const covered = monthDates.every(
      ({ date }) => date <= until && (!inactive_from || date < inactive_from),
    );
    const joined = !lastGrey || monthDates.every(({ date }) => date > lastGrey);
    if (!covered || !joined) continue;
    const actual = records.filter(
      (rec) => rec.status === 'absent' && rec.date.startsWith(prefix),
    ).length;
    if (actual !== expected) {
      warnings.push(
        `${name}: ${MONTHS[month]} ${tab.year} has ${actual} absences but the sheet total says ${expected}`,
      );
    }
  }

  return { name, records, inactive_from };
}

/**
 * Plan one tab. Dates after `until` (ISO day) are left out, so future
 * sessions aren't recorded as attended.
 */
export function readAttendanceTab(tab: SheetTab, until: string): TabPlan {
  const warnings: Array<string> = [];
  const columns = readColumns(tab, warnings);
  const players: Array<PlayerPlan> = [];
  const off_list: Array<string> = [];

  let section: 'players' | 'gap' | 'off' = 'players';
  for (let r = 3; r < tab.rows.length; r++) {
    const row = tab.rows[r] ?? [];
    const name = text(row[0]);

    if (!name) {
      if (section === 'players') section = 'gap';
      continue;
    }
    if (name.toUpperCase() === 'OFF') {
      section = 'off';
      continue;
    }
    if (section === 'players') {
      players.push(readPlayer(tab, row, r, columns, until, warnings));
    } else {
      off_list.push(name);
    }
  }

  return {
    title: tab.title,
    year: tab.year,
    dates: columns.dates
      .map(({ date }) => date)
      .filter((date) => date <= until)
      .sort(),
    players,
    off_list,
    warnings,
  };
}

/** Lowercase, NFC, no parenthesised suffix: "Mỹ Kim (Chuối)" → "mỹ kim". */
export function normalizeName(name: string) {
  return name
    .normalize('NFC')
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Match a sheet name to one user: exact normalized name first, then a unique
 * user whose full name ends with it ("Trúc Nguyên" → "Nguyễn Trúc Nguyên").
 */
export function matchName<T extends { id: string; name: string }>(
  sheetName: string,
  users: ReadonlyArray<T>,
): { user: T | null; candidates: Array<T> } {
  const target = normalizeName(sheetName);
  if (!target) return { user: null, candidates: [] };

  const exact = users.filter((u) => normalizeName(u.name) === target);
  if (exact.length === 1) return { user: exact[0] ?? null, candidates: exact };
  if (exact.length > 1) return { user: null, candidates: exact };

  const suffix = users.filter((u) =>
    normalizeName(u.name).endsWith(` ${target}`),
  );
  return {
    user: suffix.length === 1 ? (suffix[0] ?? null) : null,
    candidates: suffix,
  };
}

export type AbsenceRate = {
  name: string;
  sessions: number;
  absences: number;
  /** Percentage, two decimals; what the app shows as 100 − present rate. */
  rate: number;
};

const percent = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 10000) / 100 : 0;

/**
 * Absence rate per player and for the team over a tab, counted the way the
 * app counts it: absences over every session recorded for them (on time,
 * late or absent).
 */
export function absenceRates(plan: TabPlan) {
  const players: Array<AbsenceRate> = plan.players.map(({ name, records }) => {
    const absences = records.filter((r) => r.status === 'absent').length;
    return {
      name,
      sessions: records.length,
      absences,
      rate: percent(absences, records.length),
    };
  });
  const sessions = players.reduce((sum, p) => sum + p.sessions, 0);
  const absences = players.reduce((sum, p) => sum + p.absences, 0);

  return {
    players,
    team: {
      name: 'Team',
      sessions,
      absences,
      rate: percent(absences, sessions),
    },
  };
}

export type PlannedMember = {
  name: string;
  /** First session they were recorded at, across every tab. */
  first_date: string;
  /** Inactive from this date per the latest tab they appear in, or null. */
  inactive_from: string | null;
};

/**
 * One entry per player across tabs (oldest first), for creating the members
 * the app doesn't have yet. A later tab without a mark means they came back;
 * a later tab listing them under "OFF" means they left by its first session.
 */
export function planMembers(plans: ReadonlyArray<TabPlan>) {
  const members = new Map<string, PlannedMember>();

  for (const plan of [...plans].sort((a, b) => a.year - b.year)) {
    for (const { name, records, inactive_from } of plan.players) {
      const first = records[0]?.date ?? inactive_from;
      if (!first) continue;
      const known = members.get(name);
      members.set(name, {
        name,
        first_date:
          known && known.first_date < first ? known.first_date : first,
        inactive_from,
      });
    }
    // Listed under "OFF" in a later tab: gone by that tab's first session.
    const start = plan.dates[0];
    for (const name of plan.off_list) {
      const known = members.get(name);
      if (known && !known.inactive_from && start) {
        known.inactive_from = start;
      }
    }
  }

  return [...members.values()];
}
