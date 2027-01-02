import {
  getComingUp,
  getOverviewStats,
  getUpcomingMatches,
} from '@/actions/analytics';
import {
  MOCK_OVERVIEW_STATS,
  MOCK_SESSION_EVENT,
  MOCK_UPCOMING_MATCH,
} from '@/test/mocks/analytics';
import { MOCK_AWAY_TEAM } from '@/test/mocks/team';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import {
  ComingUpSection,
  NextMatchSection,
  TeamSummarySection,
} from './OverviewSections';

vi.mock('@/actions/analytics', () => ({
  getComingUp: vi.fn(),
  getOverviewStats: vi.fn(),
  getUpcomingMatches: vi.fn(),
}));

describe('OverviewSections', () => {
  setupTestLifecycle();

  test('NextMatchSection shows the first upcoming match', async () => {
    vi.mocked(getUpcomingMatches).mockResolvedValue([MOCK_UPCOMING_MATCH]);

    renderWithUI(await NextMatchSection());

    expect(screen.getByText(`vs ${MOCK_AWAY_TEAM.name}`)).toBeInTheDocument();
  });

  test('NextMatchSection shows the empty state without a match', async () => {
    vi.mocked(getUpcomingMatches).mockResolvedValue([]);

    renderWithUI(await NextMatchSection());

    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  test('TeamSummarySection shows the team stats', async () => {
    vi.mocked(getOverviewStats).mockResolvedValue(MOCK_OVERVIEW_STATS);

    renderWithUI(await TeamSummarySection());

    expect(
      screen.getByText(String(MOCK_OVERVIEW_STATS.active_players)),
    ).toBeInTheDocument();
  });

  test('ComingUpSection lists the events', async () => {
    vi.mocked(getComingUp).mockResolvedValue([MOCK_SESSION_EVENT]);

    renderWithUI(await ComingUpSection());

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});
