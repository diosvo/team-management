import { permanentRedirect } from 'next/navigation';

import PerformancePage, { generateMetadata } from './page';

vi.mock('next/navigation', () => ({
  permanentRedirect: vi.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
}));

describe('PerformancePage', () => {
  const setup = (query: Record<string, string | Array<string> | undefined>) =>
    PerformancePage({
      params: Promise.resolve({ id: 'player-1' }),
      searchParams: Promise.resolve(query),
    } as never);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toBe('Performance');
    expect(metadata.description).toBe(
      'Attendance, test results and match statistics for a player',
    );
  });

  test('sends old links to the profile Performance tab', async () => {
    await expect(setup({})).rejects.toThrow('NEXT_REDIRECT');

    expect(permanentRedirect).toHaveBeenCalledWith(
      '/profile/player-1?section=performance',
    );
  });

  test('keeps the period, tab and repeated params', async () => {
    await expect(
      setup({
        from: '2026-01-01',
        to: '2026-12-31',
        tab: 'matches',
        page: ['1', '2'],
        empty: undefined,
      }),
    ).rejects.toThrow('NEXT_REDIRECT');

    expect(permanentRedirect).toHaveBeenCalledWith(
      '/profile/player-1?section=performance&from=2026-01-01&to=2026-12-31&tab=matches&page=1&page=2',
    );
  });

  test('ignores a section param from the old link', async () => {
    await expect(setup({ section: 'profile' })).rejects.toThrow(
      'NEXT_REDIRECT',
    );

    expect(permanentRedirect).toHaveBeenCalledWith(
      '/profile/player-1?section=performance',
    );
  });
});
