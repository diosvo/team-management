import { UpsertTeamSchema } from './team';

describe('UpsertTeamSchema establish_year', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('accepts the new year without a restart, and refuses the next one', () => {
    const year = new Date().getFullYear() + 1;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(year, 5, 1));

    const parse = (establish_year: number) =>
      UpsertTeamSchema.safeParse({ name: 'Rovers', establish_year }).success;

    expect(parse(year)).toBe(true);
    expect(parse(year + 1)).toBe(false);
    expect(UpsertTeamSchema.parse({ name: 'Rovers' }).establish_year).toBe(
      year,
    );
  });
});
