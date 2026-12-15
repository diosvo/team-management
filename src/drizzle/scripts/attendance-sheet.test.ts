import {
  absenceRates,
  matchName,
  normalizeName,
  planMembers,
  readAttendanceTab,
  type SheetCell,
  type SheetTab,
} from './attendance-sheet';

const v = (value: string): SheetCell => ({ v: value });

/**
 * Two months, two sessions each:
 *   A       B     C   D   E    F   G   H
 *   Month         Jan         Feb
 *   Date          06  08  /m   03  05  /m
 */
function tab(
  players: Array<Array<SheetCell>>,
  extra: Array<Array<SheetCell>> = [],
): SheetTab {
  return {
    title: 'Attendance 2026',
    year: 2026,
    rows: [
      [v('Month'), v('Absence'), v('January'), {}, {}, v('Feb')],
      [v('Date'), {}, v('06'), v('08'), v('/ m'), v('03'), v('5'), v('/ m')],
      [v('/ team')],
      ...players,
      ...extra,
    ],
  };
}

describe('readAttendanceTab', () => {
  test('reads dates, absences with notes and attendance', () => {
    const plan = readAttendanceTab(
      tab([
        [
          v('An'),
          v('1'),
          { v: 'x', note: 'Knee\n' },
          {},
          v('1'),
          {},
          {},
          v('0'),
        ],
      ]),
      '2026-12-31',
    );

    expect(plan.dates).toEqual([
      '2026-01-06',
      '2026-01-08',
      '2026-02-03',
      '2026-02-05',
    ]);
    expect(plan.players).toEqual([
      {
        name: 'An',
        inactive_from: null,
        records: [
          { date: '2026-01-06', status: 'absent', reason: 'Knee' },
          { date: '2026-01-08', status: 'on_time', reason: null },
          { date: '2026-02-03', status: 'on_time', reason: null },
          { date: '2026-02-05', status: 'on_time', reason: null },
        ],
      },
    ]);
    expect(plan.warnings).toEqual([]);
  });

  test('stops at a red cell or OFF', () => {
    const plan = readAttendanceTab(
      tab([
        [v('An'), {}, {}, { bg: 'red' }, v('0'), { bg: 'red' }, {}, v('0')],
        [v('Bao'), {}, {}, {}, v('0'), v('OFF'), {}, v('0')],
      ]),
      '2026-12-31',
    );

    expect(plan.players[0]!.inactive_from).toBe('2026-01-08');
    expect(plan.players[0]!.records.map((r) => r.date)).toEqual(['2026-01-06']);
    expect(plan.players[1]!.inactive_from).toBe('2026-02-03');
    expect(plan.players[1]!.records).toHaveLength(2);
  });

  test('skips dates up to the last grey cell and months without a total', () => {
    const plan = readAttendanceTab(
      tab([
        [v('An'), {}, { bg: 'grey' }, {}, v('0'), {}, {}, v('0')],
        [v('Bao'), {}, {}, {}, {}, v('x'), {}, v('1')],
      ]),
      '2026-12-31',
    );

    expect(plan.players[0]!.records.map((r) => r.date)).toEqual([
      '2026-01-08',
      '2026-02-03',
      '2026-02-05',
    ]);
    expect(plan.players[1]!.records.map((r) => r.date)).toEqual([
      '2026-02-03',
      '2026-02-05',
    ]);
  });

  test('leaves out dates after `until`', () => {
    const plan = readAttendanceTab(
      tab([[v('An'), {}, {}, {}, v('0'), {}, { bg: 'red' }, v('0')]]),
      '2026-02-03',
    );

    expect(plan.dates.at(-1)).toBe('2026-02-03');
    expect(plan.players[0]!.records).toHaveLength(3);
    // A red mark after `until` isn't applied yet.
    expect(plan.players[0]!.inactive_from).toBeNull();
  });

  test('reads a "late" note as late and leaves out other notes on blank cells', () => {
    const plan = readAttendanceTab(
      tab([
        [
          v('An'),
          {},
          { note: 'late' },
          { note: 'injury' },
          v('0'),
          {},
          {},
          v('0'),
        ],
      ]),
      '2026-12-31',
    );

    expect(plan.players[0]!.records.slice(0, 2)).toEqual([
      { date: '2026-01-06', status: 'late', reason: null },
      { date: '2026-02-03', status: 'on_time', reason: null },
    ]);
    expect(plan.warnings).toEqual([
      'An: note "injury" on an unmarked cell at D4; left out',
    ]);
  });

  test('warns about totals that disagree, odd values and rows that stop', () => {
    const plan = readAttendanceTab(
      tab([[v('An'), {}, v('x'), v('?'), v('2')]]),
      '2026-12-31',
    );

    expect(plan.warnings).toEqual([
      'An: unexpected value "?" at D4; skipped',
      'An: no data after 2026-01 and no inactive mark; not marked inactive',
      'An: jan 2026 has 1 absences but the sheet total says 2',
    ]);
  });

  test('collects the OFF list after the player rows', () => {
    const plan = readAttendanceTab(
      tab(
        [[v('An'), {}, {}, {}, v('0'), {}, {}, v('0')]],
        [[], [v('OFF')], [v('Chi')]],
      ),
      '2026-12-31',
    );

    expect(plan.players.map((p) => p.name)).toEqual(['An']);
    expect(plan.off_list).toEqual(['Chi']);
  });
});

describe('matchName', () => {
  const users = [
    { id: '1', name: 'Nguyễn Trúc Nguyên' },
    { id: '2', name: 'Mỹ Kim' },
    { id: '3', name: 'Trần Ngọc Yến' },
    { id: '4', name: 'Lê Ngọc Yến' },
  ];

  test('normalizes case, spacing and a nickname in brackets', () => {
    expect(normalizeName('  Mỹ  Kim (Chuối) ')).toBe('mỹ kim');
  });

  test('matches exactly, then by unique surname-free suffix', () => {
    expect(matchName('Mỹ Kim (Chuối)', users).user?.id).toBe('2');
    expect(matchName('Trúc Nguyên', users).user?.id).toBe('1');
  });

  test('gives up on several or no matches', () => {
    expect(matchName('Ngọc Yến', users)).toEqual({
      user: null,
      candidates: [users[2], users[3]],
    });
    expect(matchName('Sói', users)).toEqual({ user: null, candidates: [] });
    expect(matchName('(x)', users)).toEqual({ user: null, candidates: [] });
  });
});

describe('absenceRates', () => {
  test('counts absences over recorded sessions, per player and team', () => {
    const plan = readAttendanceTab(
      tab([
        [v('An'), {}, v('x'), {}, v('1'), {}, {}, v('0')],
        [v('Bao'), {}, v('x'), v('x'), v('2'), { bg: 'red' }, {}, v('0')],
      ]),
      '2026-12-31',
    );

    expect(absenceRates(plan)).toEqual({
      players: [
        { name: 'An', sessions: 4, absences: 1, rate: 25 },
        { name: 'Bao', sessions: 2, absences: 2, rate: 100 },
      ],
      team: { name: 'Team', sessions: 6, absences: 3, rate: 50 },
    });
  });

  test('is 0% with no sessions', () => {
    const plan = readAttendanceTab(
      tab([[v('An'), {}, { bg: 'red' }]]),
      '2026-12-31',
    );
    expect(absenceRates(plan).team.rate).toBe(0);
  });
});

describe('planMembers', () => {
  test('keeps the first date and the latest inactive mark', () => {
    const older = readAttendanceTab(
      tab([
        [v('An'), {}, {}, {}, v('0'), { bg: 'red' }, {}, v('0')],
        [v('Bao'), {}, { bg: 'grey' }, {}, v('0'), {}, {}, v('0')],
        [v('Chi'), {}, { bg: 'red' }],
      ]),
      '2026-12-31',
    );
    const newer = readAttendanceTab(
      {
        ...tab(
          [[v('An'), {}, {}, {}, v('0'), {}, {}, v('0')]],
          [[], [v('OFF')], [v('Bao')], [v('Chi')]],
        ),
        year: 2027,
      },
      '2027-12-31',
    );

    expect(planMembers([newer, older])).toEqual([
      { name: 'An', first_date: '2026-01-06', inactive_from: null },
      { name: 'Bao', first_date: '2026-01-08', inactive_from: '2027-01-06' },
      { name: 'Chi', first_date: '2026-01-06', inactive_from: '2026-01-06' },
    ]);
  });
});
