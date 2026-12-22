import { getUpcomingMatches } from '@/actions/analytics';
import { MOCK_LEAGUE } from '@/test/mocks/league';
import { MOCK_LOCATION, MOCK_LOCATION_2 } from '@/test/mocks/location';
import { MOCK_MATCH } from '@/test/mocks/match';
import { MOCK_AWAY_TEAM } from '@/test/mocks/team';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import UpcomingMatches from './UpcomingMatches';

vi.mock('@/actions/analytics', () => ({
  getUpcomingMatches: vi.fn(),
}));

vi.mock('@/components/schedule/ShareSchedule', () => ({
  ShareButton: () => <button>Share to group</button>,
}));

describe('UpcomingMatches', () => {
  const mockGetUpcomingMatches = vi.mocked(getUpcomingMatches);

  // Full timestamp: a date-only string is UTC midnight and misses `isToday` west of UTC
  const TODAY = new Date().toISOString();

  const MOCK_MATCHES = [
    {
      ...MOCK_MATCH,
      away_team: { name: MOCK_AWAY_TEAM.name },
      match_id: 'match-today',
      date: TODAY,
      time: '10:00',
      location: { name: MOCK_LOCATION.name },
      league: { league_id: MOCK_LEAGUE.league_id, name: MOCK_LEAGUE.name },
    },
    {
      ...MOCK_MATCH,
      away_team: { name: MOCK_AWAY_TEAM.name },
      match_id: 'match-friendly',
      date: '2099-12-31',
      time: '14:00',
      location: { name: MOCK_LOCATION_2.name },
      league: null,
    },
  ];

  const setup = async (
    matches: Awaited<ReturnType<typeof getUpcomingMatches>>,
  ) => {
    mockGetUpcomingMatches.mockResolvedValue(matches);
    return renderWithUI(await UpcomingMatches());
  };

  setupTestLifecycle();

  test('renders the card title and description', async () => {
    await setup([]);

    expect(screen.getByText('Upcoming Matches')).toBeInTheDocument();
    expect(screen.getByText('Next 3 scheduled games')).toBeInTheDocument();
  });

  test('renders the empty state when there are no matches', async () => {
    await setup([]);

    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(
      screen.getByText('Focus on training and get ready for the next game!'),
    ).toBeInTheDocument();
  });

  test('renders the match details, locations and league names', async () => {
    await setup(MOCK_MATCHES);

    expect(screen.getByText(MOCK_LOCATION.name)).toBeInTheDocument();
    expect(screen.getByText(MOCK_LOCATION_2.name)).toBeInTheDocument();
    expect(screen.getByText(MOCK_LEAGUE.name)).toBeInTheDocument();
    expect(screen.getByText('Friendly')).toBeInTheDocument();
    expect(screen.getByText('10:00')).toBeInTheDocument();
    expect(screen.getByText('14:00')).toBeInTheDocument();
  });

  test('shows the Today badge for matches scheduled today', async () => {
    await setup(MOCK_MATCHES);

    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  test('offers the group chat message on each match', async () => {
    await setup(MOCK_MATCHES);

    expect(
      screen.getAllByRole('button', { name: 'Share to group' }),
    ).toHaveLength(MOCK_MATCHES.length);
  });
});
