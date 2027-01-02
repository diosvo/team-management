import type React from 'react';
import { head, pick } from 'es-toolkit';
import { nth } from 'es-toolkit/compat';

import { MatchStatus } from '@/utils/enum';

import { upsertMatch } from '@/actions/match';
import usePermissions from '@/hooks/use-permissions';
import { MOCK_MATCH } from '@/test/mocks/match';
import {
  act,
  createPermissionsMock,
  createToasterMock,
  expectNoA11yViolations,
  fireEvent,
  mockToaster,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import { UpsertMatch } from './UpsertMatch';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/actions/match', () => ({
  upsertMatch: vi.fn(),
}));

vi.mock('@/actions/league', () => ({
  getLeagues: vi.fn(),
}));

vi.mock('@/actions/team', () => ({
  getTeams: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

// Stub the pickers and call their item callbacks with a sample item
vi.mock('@/components/SearchableSelect', () => ({
  SearchableSelectField: ({
    name,
    renderItem,
    itemToString,
    itemToValue,
  }: {
    name: string;
  } & Partial<{
    renderItem: (item: Record<string, unknown>) => React.ReactNode;
    itemToString: (item: Record<string, unknown>) => string;
    itemToValue: (item: Record<string, unknown>) => string;
  }>) => {
    const sample = {
      name: 'Sample',
      league_id: 'l1',
      team_id: 't1',
      status: 'ongoing',
    };
    return (
      <div data-testid={`select-${name}`}>
        {renderItem?.(sample)}
        {itemToString?.(sample)}
        {itemToValue?.(sample)}
      </div>
    );
  },
}));

vi.mock('@/components/common/LocationSelection', () => ({
  default: () => <div data-testid="location-selection" />,
}));

describe('UpsertMatch', () => {
  const mockUsePermissions = vi.mocked(usePermissions);
  const mockUpsertMatch = vi.mocked(upsertMatch);

  // The schema demands uuids for the team/league ids.
  const AWAY_TEAM_ID = '11111111-1111-4111-8111-111111111111';
  const LEAGUE_ID = '22222222-2222-4222-8222-222222222222';

  const EXISTING_MATCH = {
    ...pick(MOCK_MATCH, [
      'match_id',
      'date',
      'status',
      'home_team_score',
      'away_team_score',
      'is_5x5',
    ]),
    away_team: AWAY_TEAM_ID,
    league_id: LEAGUE_ID,
    location_id: null,
    // The time input round-trips seconds.
    time: `${MOCK_MATCH.time}:00`,
  };

  const open = async (
    action: 'Add' | 'Update' = 'Add',
    item: Record<string, unknown> = { match_id: '' },
    canEdit = true,
  ) => {
    mockUsePermissions.mockReturnValue(
      createPermissionsMock({ can: () => canEdit }),
    );

    const view = renderWithUI(<UpsertMatch.Viewport />);

    // Match the id the component closes on submit for the "Update" action.
    const id = action === 'Update' ? 'update-match' : 'add-match';
    await act(async () => {
      UpsertMatch.open(id, { action, item });
    });

    return view;
  };

  setupTestLifecycle();

  beforeEach(() => {
    mockUseQueryStates({ from: '2026-01-01', to: '2026-12-31' });
  });

  afterEach(() => {
    act(() => {
      UpsertMatch.removeAll();
    });
  });

  test('should be accessible', async () => {
    await open();

    await expectNoA11yViolations();
  });

  test('renders the dialog title and fields for the given action', async () => {
    await open('Add');

    expect(await screen.findByText('Add match')).toBeInTheDocument();
    expect(screen.getByText('Date')).toBeInTheDocument();
    expect(screen.getByText('Time')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
  });

  test('shows the score fields only for a completed match', async () => {
    await open('Update', EXISTING_MATCH);

    expect(await screen.findByText('Our Score')).toBeVisible();
    expect(screen.getByText('Their Score')).toBeVisible();
  });

  test('hides the score fields for a new, scheduled match', async () => {
    await open('Add');

    await screen.findByText('Add match');

    // Visibility keeps the fields mounted but hidden.
    expect(screen.getByText('Our Score')).not.toBeVisible();
  });

  test('records the score once a new match is marked completed', async () => {
    mockUpsertMatch.mockResolvedValue({ success: true, message: 'Saved' });

    const { user } = await open('Add', {
      match_id: '',
      away_team: AWAY_TEAM_ID,
      location_id: null,
    });

    await user.click(await screen.findByText('Completed'));

    const spinbuttons = screen.getAllByRole('spinbutton');
    const ours = head(spinbuttons)!;
    const theirs = nth(spinbuttons, 1)!;
    await user.clear(ours);
    await user.type(ours, '72');
    await user.clear(theirs);
    await user.type(theirs, '65');

    const submit = screen.getByRole('button', { name: /add/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertMatch).toHaveBeenCalledWith(
        '',
        expect.objectContaining({
          status: MatchStatus.COMPLETED,
          home_team_score: 72,
          away_team_score: 65,
        }),
      );
    });
  });

  test('saves a 3x3 match once the 5x5 switch is turned off', async () => {
    mockUpsertMatch.mockResolvedValue({ success: true, message: 'Saved' });

    const { user } = await open('Update', EXISTING_MATCH);

    await user.click(await screen.findByText('5x5'));

    const submit = screen.getByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertMatch).toHaveBeenCalledWith(
        EXISTING_MATCH.match_id,
        expect.objectContaining({ is_5x5: false }),
      );
    });
  });

  test('clears the score when a completed match is moved off completed', async () => {
    mockUpsertMatch.mockResolvedValue({ success: true, message: 'Saved' });

    const { user } = await open('Update', EXISTING_MATCH);

    await user.click(await screen.findByText('Cancelled'));

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertMatch).toHaveBeenCalledWith(
        EXISTING_MATCH.match_id,
        expect.objectContaining({
          status: MatchStatus.CANCELLED,
          home_team_score: 0,
          away_team_score: 0,
        }),
      );
    });
  });

  test('renders the opponent and location pickers', async () => {
    await open('Add');

    expect(await screen.findByTestId('select-away_team')).toBeInTheDocument();
    expect(screen.getByTestId('location-selection')).toBeInTheDocument();
  });

  test('shows the last updated timestamp when the match has one', async () => {
    await open('Update', {
      ...EXISTING_MATCH,
      updated_at: new Date('2026-02-01T10:00:00Z'),
    });

    expect(await screen.findByText(/Last updated on/)).toBeInTheDocument();
  });

  describe('league match toggle', () => {
    test('starts on and reveals the league picker when the match has a league', async () => {
      await open('Update', EXISTING_MATCH);

      expect(await screen.findByTestId('select-league_id')).toBeVisible();
    });

    test('starts off when the match has no league', async () => {
      await open('Update', { ...EXISTING_MATCH, league_id: null });

      await screen.findByText('Update match');

      // Visibility keeps the picker mounted but hidden.
      expect(screen.getByTestId('select-league_id')).not.toBeVisible();
    });

    test('reveals the league picker once toggled on', async () => {
      const { user } = await open('Update', {
        ...EXISTING_MATCH,
        league_id: null,
      });

      await user.click(await screen.findByText('League Match'));

      await waitFor(() =>
        expect(screen.getByTestId('select-league_id')).toBeVisible(),
      );
    });

    test('hides the league picker from a user who cannot edit', async () => {
      await open('Update', EXISTING_MATCH, false);

      await screen.findByText('Update match');

      expect(screen.queryByTestId('select-league_id')).not.toBeInTheDocument();
    });
  });

  test('submits the match through upsertMatch', async () => {
    mockUpsertMatch.mockResolvedValue({ success: true, message: 'Saved' });

    const { user } = await open('Update', EXISTING_MATCH);

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertMatch).toHaveBeenCalledWith(
        EXISTING_MATCH.match_id,
        expect.objectContaining({
          away_team: AWAY_TEAM_ID,
          league_id: LEAGUE_ID,
          date: EXISTING_MATCH.date,
        }),
      );
    });
  });

  test('clears the league when the match is not a league match', async () => {
    mockUpsertMatch.mockResolvedValue({ success: true, message: 'Saved' });

    const { user } = await open('Update', EXISTING_MATCH);

    await user.click(await screen.findByText('League Match'));

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockUpsertMatch).toHaveBeenCalledWith(
        EXISTING_MATCH.match_id,
        expect.objectContaining({ league_id: null }),
      );
    });
  });

  describe('after adding a match', () => {
    const NEW_MATCH = { ...EXISTING_MATCH, match_id: '' };

    const add = async (item: Record<string, unknown> = NEW_MATCH) => {
      const { user } = await open('Add', item);
      const submit = await screen.findByRole('button', { name: /add/i });
      await waitFor(() => expect(submit).toBeEnabled());
      await user.click(submit);
      await waitFor(() => expect(mockToaster.update).toHaveBeenCalled());
    };

    beforeEach(() => {
      mockUpsertMatch.mockResolvedValue({ success: true, message: 'Added' });
    });

    test('closes the dialog, without a score error', async () => {
      await add({ ...NEW_MATCH, date: '2026-05-01' });

      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(
        screen.queryByText('Only a completed match can carry a score'),
      ).not.toBeInTheDocument();
    });

    test('stays open with the values when the save fails', async () => {
      mockUpsertMatch.mockResolvedValue({ success: false, message: 'Failed' });

      await add({ ...NEW_MATCH, date: '2025-05-01' });

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Completed' })).toBeChecked();
      expect(mockToaster.update).toHaveBeenCalledWith('toast-id', {
        type: 'error',
        title: 'Failed',
        description: undefined,
      });
    });

    test.each([
      ['before the range', '2025-12-31', true],
      ['on the first day', '2026-01-01', false],
      ['on the last day', '2026-12-31', false],
      ['after the range', '2027-01-01', true],
    ])('explains a match the list hides: %s', async (_, date, hidden) => {
      await add({ ...NEW_MATCH, date });

      expect(mockToaster.update).toHaveBeenCalledWith('toast-id', {
        type: 'success',
        title: 'Added',
        description: hidden
          ? expect.stringContaining("outside the dates you're viewing")
          : undefined,
      });
    });
  });

  test('reports a failed save through the toaster', async () => {
    mockUpsertMatch.mockResolvedValue({
      success: false,
      message: 'Match already recorded',
    });

    const { user } = await open('Update', EXISTING_MATCH);

    const submit = await screen.findByRole('button', { name: /update/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() => {
      expect(mockToaster.update).toHaveBeenCalledWith(
        'toast-id',
        expect.objectContaining({
          type: 'error',
          title: 'Match already recorded',
        }),
      );
    });
  });

  test('shows the translated status error when scores exist on a non-completed match', async () => {
    await open('Update', {
      ...EXISTING_MATCH,
      status: MatchStatus.SCHEDULED,
      home_team_score: 10,
      away_team_score: 5,
    });

    await screen.findByText('Update match');

    // Submit the form directly: the button starts disabled
    act(() => {
      fireEvent.submit(document.querySelector('form')!);
    });

    expect(
      await screen.findByText('Only a completed match can carry a score'),
    ).toBeInTheDocument();
  });

  test('shows the raw status error when it has no translation', async () => {
    // An unknown status shows zod's raw message
    await open('Update', { ...EXISTING_MATCH, status: 'postponed' });

    await screen.findByText('Update match');

    act(() => {
      fireEvent.submit(document.querySelector('form')!);
    });

    expect(await screen.findByText(/^Invalid option/)).toBeInTheDocument();
  });
});
