import { head, pick } from 'es-toolkit';
import { nth } from 'es-toolkit/compat';

import { MatchResult, MatchStatus } from '@/utils/enum';

import { removeMatch } from '@/actions/match';
import { openShare } from '@/components/schedule/ShareSchedule';
import usePermissions, {
  type PermissionsResult,
} from '@/hooks/use-permissions';
import { MOCK_MATCH_RESPONSE } from '@/test/mocks/match';
import { MOCK_OTHER_TEAM } from '@/test/mocks/team';
import {
  createPermissionsMock,
  createToasterMock,
  enumText,
  expectNoA11yViolations,
  mockToaster,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';
import type { MatchWithTeams } from '@/types/match';

import MatchTable from './MatchTable';
import { UpsertMatch } from './UpsertMatch';

vi.mock('@/components/schedule/ShareSchedule', () => ({
  openShare: vi.fn(),
}));

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/match', () => ({
  removeMatch: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('./UpsertMatch', () => ({
  UpsertMatch: { open: vi.fn(), Viewport: () => null },
}));

describe('MatchTable', () => {
  const mockUsePermissions = vi.mocked(usePermissions);
  const mockRemoveMatch = vi.mocked(removeMatch);
  const mockOpen = vi.mocked(UpsertMatch.open);

  const MATCHES =
    MOCK_MATCH_RESPONSE.data as Array<unknown> as Array<MatchWithTeams>;
  const LOSS_MATCH = head(MATCHES)!;
  const WIN_MATCH = nth(MATCHES, 1)!;

  // Rename one opponent so the search can tell them apart
  const AWAY_MATCH: MatchWithTeams = {
    ...WIN_MATCH,
    match_id: 'match-3',
    away_team: pick(MOCK_OTHER_TEAM, ['team_id', 'name']),
  };

  const setup = ({
    matches = [LOSS_MATCH, AWAY_MATCH],
    can = () => false,
    isGuest = false,
    params = {},
  }: Partial<{
    matches: Array<MatchWithTeams>;
    can: PermissionsResult['can'];
    isGuest: boolean;
    params: Record<string, unknown>;
  }> = {}) => {
    mockUsePermissions.mockReturnValue(createPermissionsMock({ can, isGuest }));
    mockUseQueryStates({ page: 1, q: '', ...params });

    return renderWithUI(<MatchTable matches={matches} />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup({});

    await expectNoA11yViolations(container);
  });

  test('renders a row for each match', () => {
    setup();

    expect(screen.getByText(LOSS_MATCH.away_team.name)).toBeInTheDocument();
    expect(screen.getByText(AWAY_MATCH.away_team.name)).toBeInTheDocument();
  });

  test('renders the column headers', () => {
    setup();

    ['Opponent', 'League', 'Score', 'Result', 'Location', 'Date'].forEach(
      (header) => {
        expect(screen.getByText(header)).toBeInTheDocument();
      },
    );
  });

  test('renders the score and the result of a match', () => {
    setup({ matches: [LOSS_MATCH] });

    expect(
      screen.getByText(
        `${LOSS_MATCH.home_team_score} - ${LOSS_MATCH.away_team_score}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(enumText('matchResult', MatchResult.LOSS)),
    ).toBeInTheDocument();
  });

  test('shows no result for a match that has not been played', () => {
    setup({
      matches: [
        {
          ...LOSS_MATCH,
          status: MatchStatus.SCHEDULED,
          home_team_score: 0,
          away_team_score: 0,
          result: null,
        },
      ],
    });

    expect(
      screen.getByText(enumText('matchStatus', MatchStatus.SCHEDULED)),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(enumText('matchResult', MatchResult.LOSS)),
    ).not.toBeInTheDocument();
    // Neither a score nor a result for an unplayed fixture.
    expect(screen.getAllByText('-')).toHaveLength(2);
  });

  test('links completed matches to their box score for editors', () => {
    setup({
      can: () => true,
      matches: [
        LOSS_MATCH,
        { ...AWAY_MATCH, status: MatchStatus.SCHEDULED, result: null },
      ],
    });

    expect(screen.getByText('Box Score')).toBeInTheDocument();
    // Only the played match can carry a box score.
    expect(
      screen.getAllByRole('link', { name: 'Record box score' }),
    ).toHaveLength(1);
  });

  test('shows the empty state when there are no matches', () => {
    setup({ matches: [] });

    expect(screen.getByText('No matches found')).toBeInTheDocument();
  });

  test('filters the matches by the opponent name', () => {
    setup({ params: { q: 'hanoi' } });

    // HighlightText splits the matched substring into its own node.
    expect(screen.getByText('Hanoi', { exact: false })).toBeInTheDocument();
    expect(
      screen.queryByText(LOSS_MATCH.away_team.name),
    ).not.toBeInTheDocument();
  });

  test('opens the dialog in update mode with the opponent flattened to its id', async () => {
    const { user } = setup();

    await user.click(screen.getByText(AWAY_MATCH.away_team.name));

    expect(mockOpen).toHaveBeenCalledWith('update-match', {
      action: 'Update',
      item: { ...AWAY_MATCH, away_team: AWAY_MATCH.away_team.team_id },
    });
  });

  test('does not open the dialog for a guest', async () => {
    const { user } = setup({ isGuest: true });

    await user.click(screen.getByText(AWAY_MATCH.away_team.name));

    expect(mockOpen).not.toHaveBeenCalled();
  });

  describe('selection', () => {
    const canDelete: PermissionsResult['can'] = (_, action) =>
      action === 'delete';

    test('deletes the selected matches and reports success', async () => {
      mockRemoveMatch.mockResolvedValue({ success: true, message: 'Removed' });

      const { user } = setup({ can: canDelete });

      await user.click(
        screen.getByRole('checkbox', { name: 'Select all rows' }),
      );
      await user.click(screen.getByRole('button', { name: /delete/i }));

      await waitFor(() => {
        const ids = mockRemoveMatch.mock.calls.map(([id]) => id);
        expect(ids).toEqual(
          expect.arrayContaining([LOSS_MATCH.match_id, AWAY_MATCH.match_id]),
        );
      });

      expect(mockToaster.update).toHaveBeenCalledWith(
        'toast-id',
        expect.objectContaining({ type: 'success' }),
      );
    });

    test('warns when some deletions fail', async () => {
      mockRemoveMatch
        .mockResolvedValueOnce({ success: true, message: 'Removed' })
        .mockResolvedValueOnce({ success: false, message: 'nope' });

      const { user } = setup({ can: canDelete });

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

  test('shares an upcoming match without opening the form', async () => {
    const { user } = setup({
      matches: [
        LOSS_MATCH,
        { ...AWAY_MATCH, date: '2099-12-24', status: MatchStatus.SCHEDULED },
      ],
      can: () => true,
    });

    await user.click(screen.getByRole('button', { name: 'Share to group' }));

    expect(openShare).toHaveBeenCalledWith({
      kind: 'upcoming',
      events: [expect.objectContaining({ opponent: MOCK_OTHER_TEAM.name })],
    });
    expect(mockOpen).not.toHaveBeenCalled();
  });
});
