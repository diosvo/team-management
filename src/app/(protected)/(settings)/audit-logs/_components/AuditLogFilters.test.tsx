import { AuditStatus } from '@/utils/enum';

import { useSessionContext } from '@/providers/session';
import { MOCK_AUDIT_FILTER_LOGS } from '@/test/mocks/audit';
import { MOCK_SESSION_USER, MOCK_USER } from '@/test/mocks/user';
import {
  createSessionMock,
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';
import type { AuditLogRow } from '@/types/audit';

import AuditLogFilters from './AuditLogFilters';

vi.mock('@/providers/session', () => ({ useSessionContext: vi.fn() }));

describe('AuditLogFilters', () => {
  const setSearchParams = vi.fn();

  const setup = ({
    logs = MOCK_AUDIT_FILTER_LOGS,
    signedIn = null,
    params = {},
  }: Partial<{
    logs: Array<AuditLogRow>;
    signedIn: typeof MOCK_SESSION_USER | null;
    params: Record<string, unknown>;
  }> = {}) => {
    vi.mocked(useSessionContext).mockReturnValue(
      createSessionMock({ user: signedIn }),
    );
    mockUseQueryStates(
      {
        q: '',
        from: '2026-12-01',
        to: '2026-12-15',
        actor: [],
        action: [],
        status: [],
        page: 1,
        ...params,
      },
      setSearchParams,
    );
    return renderWithUI(<AuditLogFilters logs={logs} />);
  };

  const openDrawer = async (user: ReturnType<typeof setup>['user']) => {
    await user.click(screen.getByRole('button', { name: /filters/i }));
    await screen.findByText('Advanced Filters');
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('searches record ids, beside the date range', () => {
    setup();

    expect(
      screen.getByPlaceholderText('Search record ID...'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Date:/ })).toBeInTheDocument();
  });

  test('applies the chosen outcome and resets the page', async () => {
    const { user } = setup();
    await openDrawer(user);

    await user.click(screen.getByText('Denied'));
    await user.click(screen.getByRole('button', { name: /^show/i }));

    expect(setSearchParams).toHaveBeenCalledWith(
      expect.objectContaining({ status: [AuditStatus.FORBIDDEN], page: 1 }),
    );
  });

  test('offers the actors and actions in the rows, and applies them', async () => {
    const { user } = setup();
    await openDrawer(user);

    expect(screen.getByText('u-gone')).toBeInTheDocument();
    await user.click(screen.getByText('System'));
    await user.click(
      screen.getByRole('checkbox', { name: 'Matches · Delete 2' }),
    );
    await user.click(screen.getByRole('button', { name: /^show/i }));

    expect(setSearchParams).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: ['system'],
        action: ['matches.delete'],
        page: 1,
      }),
    );
  });

  test('offers the signed-in member as "Me"', async () => {
    const { user } = setup({
      signedIn: { ...MOCK_SESSION_USER, id: MOCK_USER.id },
    });
    await openDrawer(user);

    expect(screen.getByText('Me')).toBeInTheDocument();
    expect(screen.queryByText(MOCK_USER.name)).not.toBeInTheDocument();
  });

  test('puts every action under its page, in plain words', async () => {
    const { user } = setup({
      logs: [
        { actor_id: null, action: 'reports.run' },
        { actor_id: null, action: 'report_schedule.toggle' },
        { actor_id: null, action: 'accounts.mystery_verb' },
      ] as Array<AuditLogRow>,
    });
    await openDrawer(user);

    await user.click(screen.getByRole('button', { name: /^Reports/ }));

    ['Reports', 'Run 1', 'Schedule: Turn On/Off 1'].forEach((name) =>
      expect(screen.getByRole('checkbox', { name })).toBeInTheDocument(),
    );
    // A page with one action takes one row; unknown verbs read as words
    expect(
      screen.getByRole('checkbox', { name: 'Accounts · Mystery Verb 1' }),
    ).toBeInTheDocument();
  });

  test('counts the entries behind each option and the draft', async () => {
    const { user } = setup();
    await openDrawer(user);
    expect(
      screen.getByRole('button', { name: 'Show 3 entries' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Reports · Run 1' }));

    expect(
      screen.getByRole('button', { name: 'Show 1 entry' }),
    ).toBeInTheDocument();
  });

  test('keeps applied filters removable when these dates have no such row', async () => {
    const { user } = setup({
      logs: [],
      params: { actor: ['system', 'u-gone'], action: ['leagues.edit'] },
    });

    ['System', 'u-gone', 'Leagues · Edit'].forEach((label) =>
      expect(
        screen.getByRole('button', { name: `Remove filter: ${label}` }),
      ).toBeInTheDocument(),
    );
    await user.click(
      screen.getByRole('button', { name: 'Remove filter: Leagues · Edit' }),
    );

    expect(setSearchParams).toHaveBeenCalledWith({ action: [], page: 1 });
  });

  test('puts the outcome above the actions', async () => {
    const { user } = setup();
    await openDrawer(user);

    expect(
      screen
        .getByText('Outcome')
        .compareDocumentPosition(screen.getByText('Action')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
