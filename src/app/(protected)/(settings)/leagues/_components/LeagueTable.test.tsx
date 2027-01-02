import { AchievementType, LeagueStatus } from '@/utils/enum';

import { removeLeague } from '@/actions/league';
import type { League } from '@/drizzle/schema';
import usePermissions, {
  type PermissionsResult,
} from '@/hooks/use-permissions';
import { MOCK_LEAGUE } from '@/test/mocks/league';
import {
  createPermissionsMock,
  createToasterMock,
  expectNoA11yViolations,
  mockToaster,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
  within,
} from '@/test/utilities';

import LeagueTable from './LeagueTable';
import { UpsertLeague } from './UpsertLeague';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/league', () => ({
  removeLeague: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('./UpsertLeague', () => ({
  UpsertLeague: { open: vi.fn(), Viewport: () => null },
}));

type LeagueRow = League & {
  player_count: number;
  achievement_type: Array<AchievementType>;
};

describe('LeagueTable', () => {
  const mockUsePermissions = vi.mocked(usePermissions);
  const mockRemoveLeague = vi.mocked(removeLeague);
  const mockOpen = vi.mocked(UpsertLeague.open);

  const buildLeague = (overrides: Partial<LeagueRow> = {}): LeagueRow => ({
    ...MOCK_LEAGUE,
    player_count: 5,
    achievement_type: [],
    ...overrides,
  });

  // Ended in the past, so the achievement shortcut can render.
  const endedLeague = buildLeague({
    achievement_type: [AchievementType.CHAMPION],
  });
  const upcomingLeague = buildLeague({
    league_id: 'league-456',
    name: 'Winter League',
    status: LeagueStatus.UPCOMING,
    start_date: '2099-01-01',
    end_date: '2099-12-31',
    player_count: 8,
  });

  const setup = ({
    leagues = [endedLeague, upcomingLeague],
    can = () => false,
    params = {},
  }: Partial<{
    leagues: Array<LeagueRow>;
    can: PermissionsResult['can'];
    params: Record<string, unknown>;
  }> = {}) => {
    mockUsePermissions.mockReturnValue(createPermissionsMock({ can }));
    mockUseQueryStates({ page: 1, q: '', status: [], ...params });

    return renderWithUI(<LeagueTable leagues={leagues} />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup({});

    await expectNoA11yViolations(container);
  });

  test('renders a row for each league', () => {
    setup();

    expect(screen.getByText(endedLeague.name)).toBeInTheDocument();
    expect(screen.getByText(upcomingLeague.name)).toBeInTheDocument();
  });

  test('renders the column headers', () => {
    setup();

    ['Name', 'No. Players', 'Start Date', 'End Date', 'Status'].forEach(
      (header) => {
        expect(screen.getByText(header)).toBeInTheDocument();
      },
    );
  });

  test('renders the player count and a capitalized status badge', () => {
    setup({ leagues: [upcomingLeague] });

    expect(
      screen.getByText(String(upcomingLeague.player_count)),
    ).toBeInTheDocument();
    expect(screen.getByText('Upcoming')).toBeInTheDocument();
  });

  test('shows the empty state when there are no leagues', () => {
    setup({ leagues: [] });

    expect(screen.getByText('No leagues found')).toBeInTheDocument();
  });

  test('filters the leagues by the search query', () => {
    setup({ params: { q: 'winter' } });

    // HighlightText splits the matched substring into its own node.
    expect(screen.getByText('Winter', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(endedLeague.name)).not.toBeInTheDocument();
  });

  test('filters the leagues by status', () => {
    setup({ params: { status: [LeagueStatus.UPCOMING] } });

    expect(screen.getByText(upcomingLeague.name)).toBeInTheDocument();
    expect(screen.queryByText(endedLeague.name)).not.toBeInTheDocument();
  });

  describe('achievement shortcut', () => {
    test('links to the achievements page for an ended league', () => {
      setup({ leagues: [endedLeague], can: () => true });

      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        `/achievements?record=${endedLeague.league_id}`,
      );
    });

    test('does not open the update dialog when the shortcut is clicked', async () => {
      // jsdom cannot navigate; cancel the anchor's default action up front.
      const preventNavigation = (event: MouseEvent) => event.preventDefault();
      window.addEventListener('click', preventNavigation, true);

      const { user } = setup({ leagues: [endedLeague], can: () => true });

      await user.click(screen.getByRole('link'));
      window.removeEventListener('click', preventNavigation, true);

      expect(mockOpen).not.toHaveBeenCalled();
    });

    test('is hidden when the user cannot create achievements', () => {
      setup({ leagues: [endedLeague], can: () => false });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    test('is hidden for a league that has not ended', () => {
      setup({ leagues: [upcomingLeague], can: () => true });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    test('is hidden when the league has no achievement type', () => {
      setup({
        leagues: [buildLeague({ achievement_type: [] })],
        can: () => true,
      });

      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
  });

  describe('row click', () => {
    test('opens the dialog in update mode for editors', async () => {
      const { user } = setup({ can: (_, action) => action === 'edit' });

      await user.click(screen.getByText(upcomingLeague.name));

      expect(mockOpen).toHaveBeenCalledWith('update-league', {
        action: 'Update',
        item: upcomingLeague,
      });
    });

    test('does nothing for viewers', async () => {
      const { user } = setup();

      await user.click(screen.getByText(upcomingLeague.name));

      expect(mockOpen).not.toHaveBeenCalled();
    });
  });

  describe('selection', () => {
    const canDelete: PermissionsResult['can'] = (_, action) =>
      action === 'delete';

    const emptyLeagues = [endedLeague, upcomingLeague].map((league) => ({
      ...league,
      player_count: 0,
    }));

    test('asks first, naming only the leagues that have players', async () => {
      mockRemoveLeague.mockResolvedValue({ success: true, message: 'Removed' });

      const { user } = setup({
        leagues: [emptyLeagues[0]!, upcomingLeague],
        can: canDelete,
      });

      await user.click(
        screen.getByRole('checkbox', { name: 'Select all rows' }),
      );
      await user.click(screen.getByRole('button', { name: /delete/i }));

      const dialog = await screen.findByRole('dialog', {
        name: 'Delete 2 leagues?',
      });
      expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
      expect(within(dialog).getByRole('listitem')).toHaveTextContent(
        `${upcomingLeague.name}: 8 players`,
      );
      expect(mockRemoveLeague).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      await waitFor(() => {
        expect(mockRemoveLeague).toHaveBeenCalledTimes(2);
      });
    });

    test('deletes leagues without players right away', async () => {
      mockRemoveLeague.mockResolvedValue({ success: true, message: 'Removed' });

      const { user } = setup({ leagues: emptyLeagues, can: canDelete });

      await user.click(
        screen.getByRole('checkbox', { name: 'Select all rows' }),
      );
      await user.click(screen.getByRole('button', { name: /delete/i }));

      // Started leagues can be selected too
      await waitFor(() => {
        expect(mockRemoveLeague).toHaveBeenCalledTimes(2);
      });
      expect(mockRemoveLeague).toHaveBeenCalledWith(endedLeague.league_id);
      expect(mockRemoveLeague).toHaveBeenCalledWith(upcomingLeague.league_id);

      expect(mockToaster.update).toHaveBeenCalledWith(
        'toast-id',
        expect.objectContaining({ type: 'success' }),
      );
    });

    test('warns when a deletion fails', async () => {
      mockRemoveLeague.mockResolvedValue({ success: false, message: 'nope' });

      const { user } = setup({ leagues: emptyLeagues, can: canDelete });

      await user.click(
        screen.getByRole('checkbox', { name: 'Select all rows' }),
      );
      await user.click(screen.getByRole('button', { name: /delete/i }));

      await waitFor(() => {
        expect(mockToaster.update).toHaveBeenCalledWith(
          'toast-id',
          expect.objectContaining({ type: 'warning' }),
        );
      });
    });
  });
});
