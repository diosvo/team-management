import { UpsertLeagueSchema } from './league';

describe('UpsertLeagueSchema', () => {
  const LEAGUE = {
    start_date: '2024-12-29',
    end_date: '2024-12-30',
    description: null,
  };

  test.each([
    ['styled letters', '𝐕𝐓𝐋 𝟑𝐱𝟑 𝟐𝟎𝟐𝟑', 'VTL 3x3 2023'],
    ['Vietnamese names', 'Giải Bóng Rổ Quận 11', 'Giải Bóng Rổ Quận 11'],
  ])('saves %s as plain text', (_, name, expected) => {
    expect(UpsertLeagueSchema.parse({ ...LEAGUE, name }).name).toBe(expected);
  });

  test('refuses an end date before the start date', () => {
    const { success } = UpsertLeagueSchema.safeParse({
      ...LEAGUE,
      name: 'VTL 3x3',
      end_date: '2024-12-28',
    });

    expect(success).toBe(false);
  });
});
