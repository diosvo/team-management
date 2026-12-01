import type { User } from '@/drizzle/schema/user';
import usePermissions from '@/hooks/use-permissions';
import { MOCK_LEAGUE } from '@/test/mocks/league';
import { MOCK_USER_WITH_PLAYER } from '@/test/mocks/user';
import {
  axeDecorativeSteps,
  createPermissionsMock,
  createToasterMock,
  expectNoA11yViolations,
  mockToaster,
  renderWithUI,
  screen,
  setupTestLifecycle,
  waitFor,
} from '@/test/utilities';

import RegistrationPageClient from './RegistrationPageClient';

import { useSavedRegistrations } from '../_helpers/use-saved-registrations';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('@/components/ui/toaster', () => createToasterMock());

vi.mock('@/actions/league', () => ({
  getLeagues: vi.fn(),
}));

// The picker hands over a narrow row; the action returns the PII fields.
const FULL_PLAYER = { ...MOCK_USER_WITH_PLAYER, phone_number: '0901234567' };
const getRegistrationPlayers = vi.fn();
vi.mock('@/actions/user', () => ({
  getRegistrationPlayers: (...args: Array<unknown>) =>
    getRegistrationPlayers(...args),
}));

vi.mock('../_helpers/use-saved-registrations', () => ({
  useSavedRegistrations: vi.fn(),
}));

const buildPdf = vi.fn();
vi.mock('../_helpers/pdf', () => ({
  buildRegistrationPdf: (...args: Array<unknown>) => buildPdf(...args),
}));

// The player and league pickers are covered by their own tests; expose plain
// buttons so this test can drive the page's own state.
vi.mock('@/components/user/PlayerSelection', () => ({
  PlayerSelectionWithActions: ({
    disabled,
    onSelectionChange,
  }: {
    disabled: boolean;
    onSelectionChange: (players: Array<User>) => void;
  }) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelectionChange([MOCK_USER_WITH_PLAYER as User])}
    >
      PlayerSelection
    </button>
  ),
  SelectedPlayers: ({ selection }: { selection: Array<User> }) => (
    <div data-testid="selected-players">{selection.length}</div>
  ),
}));

vi.mock('@/components/SearchableSelect', () => ({
  default: ({
    value,
    itemToString,
    itemToValue,
    onChange,
  }: {
    value: Nullable<typeof MOCK_LEAGUE>;
    itemToString: (item: typeof MOCK_LEAGUE) => string;
    itemToValue: (item: typeof MOCK_LEAGUE) => string;
    onChange: (item: unknown) => void;
  }) => (
    <>
      <button
        type="button"
        data-label={itemToString(MOCK_LEAGUE)}
        data-value={itemToValue(MOCK_LEAGUE)}
        onClick={() => onChange(MOCK_LEAGUE)}
      >
        LeagueSelect
      </button>
      <button type="button" onClick={() => onChange(null)}>
        ClearLeague
      </button>
      <output data-testid="selected-league">{value?.name ?? ''}</output>
    </>
  ),
}));

vi.mock('./PreviewPanel', () => ({
  default: ({
    players,
    onSave,
  }: {
    players: Array<User>;
    onSave: () => void;
  }) => (
    <>
      <div data-testid="preview-players">
        {players.map(({ phone_number }) => phone_number).join(',')}
      </div>
      <button type="button" onClick={onSave}>
        SavePreview
      </button>
    </>
  ),
}));

vi.mock('./SavedRegistrations', () => ({
  default: ({ items }: { items: Array<unknown> }) => (
    <div data-testid="saved-registrations">{items.length}</div>
  ),
}));

describe('RegistrationPageClient', () => {
  const save = vi.fn();
  const remove = vi.fn();
  const getUniqueName = vi.fn((name: string) => name);

  const setup = ({
    isAdmin = true,
    isCaptain = false,
    isCoach = false,
    saved = [],
  }: Partial<{
    isAdmin: boolean;
    isCaptain: boolean;
    isCoach: boolean;
    saved: Array<unknown>;
  }> = {}) => {
    vi.mocked(usePermissions).mockReturnValue(
      createPermissionsMock({
        isAdmin,
        isCaptain,
        isCoach,
        can: vi.fn(() => isAdmin || isCaptain || isCoach),
      }),
    );
    vi.mocked(useSavedRegistrations).mockReturnValue({
      items: saved,
      save,
      remove,
      getUniqueName,
    } as unknown as ReturnType<typeof useSavedRegistrations>);

    return renderWithUI(<RegistrationPageClient />);
  };

  setupTestLifecycle();

  beforeEach(() => {
    getUniqueName.mockImplementation((name: string) => name);
    buildPdf.mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]) });
    getRegistrationPlayers.mockResolvedValue([FULL_PLAYER]);
  });

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container, axeDecorativeSteps);
  });

  test('renders each section of the flow', () => {
    setup();

    expect(screen.getByText('Select players')).toBeInTheDocument();
    expect(screen.getByText('Choose a league')).toBeInTheDocument();
    expect(screen.getByText('Notes')).toBeInTheDocument();
    // Also the title of the third step, hence the plural query.
    expect(screen.getAllByText('Attach PDF').length).toBeGreaterThan(0);
  });

  test('renders the step indicator', () => {
    setup();

    ['Choose players', 'Pick league', 'Review & Export'].forEach((title) => {
      expect(screen.getByText(title, { exact: false })).toBeInTheDocument();
    });
  });

  test('starts with nothing selected', () => {
    setup();

    expect(screen.getByText('0 selected')).toBeInTheDocument();
    expect(screen.getByTestId('selected-players')).toHaveTextContent('0');
  });

  test('counts the players once they are selected', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'PlayerSelection' }));

    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(screen.getByTestId('selected-players')).toHaveTextContent('1');
  });

  test('passes the saved registrations straight through', () => {
    setup({ saved: [{ id: 'saved-1' }, { id: 'saved-2' }] });

    expect(screen.getByTestId('saved-registrations')).toHaveTextContent('2');
  });

  describe('permissions', () => {
    test('lets a captain edit the registration', () => {
      setup({ isAdmin: false, isCaptain: true });

      expect(
        screen.getByRole('button', { name: 'PlayerSelection' }),
      ).toBeEnabled();
    });

    test('lets a coach edit the registration', () => {
      setup({ isAdmin: false, isCoach: true });

      expect(
        screen.getByRole('button', { name: 'PlayerSelection' }),
      ).toBeEnabled();
    });

    test('locks the inputs for anyone else', () => {
      setup({ isAdmin: false, isCaptain: false });

      expect(
        screen.getByRole('button', { name: 'PlayerSelection' }),
      ).toBeDisabled();
      expect(
        screen.getByPlaceholderText('Internal notes about this registration…'),
      ).toBeDisabled();
    });
  });

  describe('league', () => {
    test('labels and keys leagues by name and id', () => {
      setup();

      const select = screen.getByRole('button', { name: 'LeagueSelect' });
      expect(select).toHaveAttribute('data-label', MOCK_LEAGUE.name);
      expect(select).toHaveAttribute('data-value', MOCK_LEAGUE.league_id);
    });

    test('selects and clears the league', async () => {
      const { user } = setup();

      await user.click(screen.getByRole('button', { name: 'LeagueSelect' }));
      expect(screen.getByTestId('selected-league')).toHaveTextContent(
        MOCK_LEAGUE.name,
      );

      await user.click(screen.getByRole('button', { name: 'ClearLeague' }));
      expect(screen.getByTestId('selected-league')).toBeEmptyDOMElement();
    });
  });

  describe('template upload', () => {
    test('swaps the dropzone for the uploaded file', async () => {
      const { user, container } = setup();
      const template = new File(['pdf'], 'form.pdf', {
        type: 'application/pdf',
      });

      expect(screen.getByText('Click to upload PDF')).toBeInTheDocument();

      await user.upload(
        container.querySelector<HTMLInputElement>('input[type="file"]')!,
        template,
      );

      expect(await screen.findByText('form.pdf')).toBeInTheDocument();
      expect(screen.queryByText('Click to upload PDF')).not.toBeInTheDocument();
    });
  });

  describe('notes', () => {
    test('tracks the character count', async () => {
      const { user } = setup();

      await user.type(
        screen.getByPlaceholderText('Internal notes about this registration…'),
        'Bring jerseys',
      );

      expect(screen.getByText('13/256')).toBeInTheDocument();
    });
  });

  describe('saving', () => {
    const selectPlayersAndLeague = async (
      user: ReturnType<typeof setup>['user'],
    ) => {
      await user.click(screen.getByRole('button', { name: 'PlayerSelection' }));
      await user.click(screen.getByRole('button', { name: 'LeagueSelect' }));
    };

    test('does nothing without a league or players', async () => {
      const { user } = setup();

      await user.click(screen.getByRole('button', { name: 'SavePreview' }));

      expect(buildPdf).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    test('fetches full rows for the selected players only', async () => {
      const { user } = setup();

      await selectPlayersAndLeague(user);

      await waitFor(() =>
        expect(screen.getByTestId('preview-players')).toHaveTextContent(
          FULL_PLAYER.phone_number,
        ),
      );
    });

    test('builds a PDF and stores it base64-encoded', async () => {
      const { user } = setup();

      await selectPlayersAndLeague(user);
      await user.click(screen.getByRole('button', { name: 'SavePreview' }));

      await waitFor(() => {
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({
            leagueName: MOCK_LEAGUE.name,
            playerCount: 1,
            filename: 'saigon-rovers-summer-league',
            pdfBase64: expect.any(String),
          }),
        );
      });
      expect(mockToaster.success).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Registration saved' }),
      );
      expect(getRegistrationPlayers).toHaveBeenCalledWith([
        MOCK_USER_WITH_PLAYER.id,
      ]);
      expect(buildPdf).toHaveBeenCalledWith(
        expect.objectContaining({ players: [FULL_PLAYER] }),
      );
    });

    test('deduplicates the saved name', async () => {
      getUniqueName.mockReturnValue('Summer League (2)');

      const { user } = setup();

      await selectPlayersAndLeague(user);
      await user.click(screen.getByRole('button', { name: 'SavePreview' }));

      await waitFor(() => {
        expect(getUniqueName).toHaveBeenCalledWith(MOCK_LEAGUE.name);
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({
            leagueName: 'Summer League (2)',
            filename: 'saigon-rovers-summer-league-(2)',
          }),
        );
      });
    });

    test('falls back to a generic message for a non-Error failure', async () => {
      buildPdf.mockRejectedValue('boom');

      const { user } = setup();

      await selectPlayersAndLeague(user);
      await user.click(screen.getByRole('button', { name: 'SavePreview' }));

      await waitFor(() => {
        expect(mockToaster.error).toHaveBeenCalledWith({
          title: 'Could not save registration',
          description: 'Something went wrong.',
        });
      });
    });

    test('reports a failure to build the PDF', async () => {
      buildPdf.mockRejectedValue(new Error('Encrypted PDF'));

      const { user } = setup();

      await selectPlayersAndLeague(user);
      await user.click(screen.getByRole('button', { name: 'SavePreview' }));

      await waitFor(() => {
        expect(mockToaster.error).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Could not save registration',
            description: 'Encrypted PDF',
          }),
        );
      });
      expect(save).not.toHaveBeenCalled();
    });
  });
});
