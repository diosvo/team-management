import { thisWeek } from '@/utils/datetime';

import usePermissions from '@/hooks/use-permissions';
import {
  createPermissionsMock,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import SessionHeader from './SessionHeader';
import { UpsertSession } from './UpsertSession';

vi.mock('@/hooks/use-permissions', () => ({
  default: vi.fn(),
}));

vi.mock('./UpsertSession', () => ({
  UpsertSession: { open: vi.fn() },
}));

describe('SessionHeader', () => {
  const mockUsePermissions = vi.mocked(usePermissions);
  const mockOpen = vi.mocked(UpsertSession.open);

  const mockSetSearchParams = vi.fn();

  const setup = (canCreate = false, view = 'list') => {
    mockUseQueryStates({ view }, mockSetSearchParams);
    mockUsePermissions.mockReturnValue(
      createPermissionsMock({ can: () => canCreate }),
    );

    return renderWithUI(<SessionHeader />);
  };

  setupTestLifecycle();

  test('renders the page title', () => {
    setup();

    expect(screen.getByText('Training Sessions')).toBeInTheDocument();
  });

  test('renders the new session button when the user can create', () => {
    setup(true);

    expect(
      screen.getByRole('button', { name: /new session/i }),
    ).toBeInTheDocument();
  });

  test('hides the new session button when the user cannot create', () => {
    setup(false);

    expect(
      screen.queryByRole('button', { name: /new session/i }),
    ).not.toBeInTheDocument();
  });

  test('opens the dialog in create mode when the button is clicked', async () => {
    const { user } = setup(true);

    await user.click(screen.getByRole('button', { name: /new session/i }));

    expect(mockOpen).toHaveBeenCalledWith('new-session', {
      action: 'Create',
      item: { session_id: '' },
    });
  });

  test('switches to the calendar on the current week', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('button', { name: 'Calendar view' }));

    expect(mockSetSearchParams).toHaveBeenCalledWith({
      view: 'calendar',
      ...thisWeek(),
      page: 1,
    });
  });

  test('switches back to the list on the default window', async () => {
    const { user } = setup(false, 'calendar');

    expect(
      screen.getByRole('button', { name: 'Calendar view' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'List view' }));

    expect(mockSetSearchParams).toHaveBeenCalledWith({
      view: null,
      from: null,
      to: null,
      page: 1,
    });
  });
});
