import { parseDateTime, readMatchesTab, type SheetCell } from './matches-sheet';

const row = (...values: Array<string | SheetCell>): Array<SheetCell> =>
  values.map((value) => (typeof value === 'string' ? { v: value } : value));

describe('parseDateTime', () => {
  test.each([
    ['12/12/2026 17:20:00', '2026-12-12', '17:20:00'],
    ['21/04/2026 18:30', '2026-04-21', '18:30:00'],
    ['19:30 14/3/2025', '2025-03-14', '19:30:00'],
    ['1/2/2026', '2026-02-01', '00:00:00'],
  ])('reads %s', (value, date, time) => {
    expect(parseDateTime(value)).toEqual({ date, time });
  });

  test.each(['Date', '5x5 Ocean', '40/13/2026'])('rejects %s', (value) => {
    expect(parseDateTime(value)).toBeNull();
  });
});

describe('readMatchesTab', () => {
  const rows = [
    row('League Matches'),
    row('Date', 'Team Name', 'Location', 'Result', 'home', 'away'),
    row('🥉 3x3 Ocean'),
    row(
      '12/12/2026 17:20:00',
      'VHUNITY',
      { v: 'Hoops', note: '498 QL13\n' },
      'W',
      '9',
      '6',
    ),
    row('12/12/2026 19:25:00', 'Lâm Đồng', 'Hoops', 'L', '11', '2'),
    row('5x5 Ocean'),
    row('08/09/2026 19:30:00', 'X-District', '', 'L'),
    row('5x5 Ocean'),
    row('15:30 28/09/2025', 'Sisterhoops', '77 Q8', 'W', '52', '47'),
    row('🥇 5x5 Empty'),
    row('Friendly Matches'),
    row('20:00 12/06/2025', 'Bình Thạnh', '', 'D', '39', '39'),
    row('20:00 13/06/2025', 'Fortis', '', 'D', '29', '30'),
    row('20:00 14/06/2025', '', '', 'W', '1', '0'),
  ];

  const plan = readMatchesTab(rows);

  test('reads leagues with medals, game type and dates', () => {
    expect(
      plan.leagues.map(({ matches, ...league }) => ({
        ...league,
        count: matches.length,
      })),
    ).toEqual([
      {
        name: '3x3 Ocean',
        start_date: '2026-12-12',
        end_date: '2026-12-12',
        year: 2026,
        medal: 'third_place',
        count: 2,
      },
      {
        name: '5x5 Ocean 2026',
        start_date: '2026-09-08',
        end_date: '2026-09-08',
        year: 2026,
        medal: null,
        count: 1,
      },
      {
        name: '5x5 Ocean 2025',
        start_date: '2025-09-28',
        end_date: '2025-09-28',
        year: 2025,
        medal: null,
        count: 1,
      },
    ]);
  });

  test('puts the club score first from the result', () => {
    const [win, loss] = plan.leagues[0]!.matches;
    expect(win).toEqual({
      row: 4,
      date: '2026-12-12',
      time: '17:20:00',
      opponent: 'VHUNITY',
      location: { name: 'Hoops', address: '498 QL13' },
      is_5x5: false,
      result: 'W',
      score: { ours: 9, theirs: 6 },
    });
    expect(loss!.score).toEqual({ ours: 2, theirs: 11 });
    expect(loss!.location).toEqual({ name: 'Hoops', address: null });
    expect(plan.leagues[1]!.matches[0]).toMatchObject({
      location: null,
      score: null,
      is_5x5: true,
    });
  });

  test('keeps friendlies out of leagues and reports odd rows', () => {
    expect(plan.friendlies).toHaveLength(1);
    expect(plan.friendlies[0]!.score).toEqual({ ours: 39, theirs: 39 });
    expect(plan.warnings).toEqual([
      'Row 7: X-District (2026-09-08) has a result but no score',
      "Row 13: result D doesn't fit 29-30; skipped",
      'Row 14: missing opponent or result; skipped',
      'Section "5x5 Empty" has no matches; skipped',
    ]);
  });

  test('skips a match before any section', () => {
    expect(
      readMatchesTab([row('Title'), row('12/12/2026', 'A', '', 'W', '1', '0')])
        .warnings,
    ).toEqual(['Row 2: match before any section; skipped']);
  });
});
