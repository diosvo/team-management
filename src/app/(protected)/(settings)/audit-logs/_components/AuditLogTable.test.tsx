import { AUDIT_LOG_LIMIT } from '@/utils/constants';
import { AuditStatus } from '@/utils/enum';

import usePermissions from '@/hooks/use-permissions';
import { useSessionContext } from '@/providers/session';
import { MOCK_AUDIT_LOG, MOCK_AUDIT_LOG_DENIED } from '@/test/mocks/audit';
import { MOCK_LOCATION } from '@/test/mocks/location';
import { MOCK_SESSION_USER, MOCK_USER } from '@/test/mocks/user';
import {
  createPermissionsMock,
  createSessionMock,
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';
import type { AuditLogRow } from '@/types/audit';

import AuditLogTable from './AuditLogTable';

// Reached indirectly through useTableState.
vi.mock('@/hooks/use-permissions', () => ({ default: vi.fn() }));
vi.mock('@/providers/session', () => ({ useSessionContext: vi.fn() }));

describe('AuditLogTable', () => {
  let signedIn: Nullable<typeof MOCK_SESSION_USER> = null;

  const setup = (
    logs: Array<AuditLogRow> = [MOCK_AUDIT_LOG, MOCK_AUDIT_LOG_DENIED],
    params: Record<string, unknown> = {},
  ) => {
    vi.mocked(usePermissions).mockReturnValue(createPermissionsMock());
    vi.mocked(useSessionContext).mockReturnValue(
      createSessionMock({ user: signedIn }),
    );
    mockUseQueryStates(
      { page: 1, q: '', status: [], actor: [], action: [], ...params },
      vi.fn(),
    );
    return renderWithUI(<AuditLogTable logs={logs} />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('shows who did what on which page, to which record, and the outcome', () => {
    setup([MOCK_AUDIT_LOG]);

    expect(screen.getByText(MOCK_USER.name)).toBeInTheDocument();
    expect(screen.getByText('Matches')).toBeInTheDocument();
    expect(screen.getByTitle('matches.delete')).toHaveTextContent('Delete');
    expect(
      screen.getByText(MOCK_LOCATION.location_id.slice(0, 8)),
    ).toBeInTheDocument();
    expect(screen.getByText('Success')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'venue' })).toBeInTheDocument();
  });

  test('shows the time before the date', () => {
    setup([MOCK_AUDIT_LOG]);

    expect(
      screen.getByText(/^\d{2}:\d{2}:\d{2} \d{2}\/12\/2026$/),
    ).toBeInTheDocument();
  });

  test('colors the outcome text instead of using a badge', () => {
    setup([MOCK_AUDIT_LOG_DENIED]);

    expect(screen.getByText('Denied').tagName).toBe('P');
  });

  test('calls the signed-in member "Me"', () => {
    signedIn = { ...MOCK_SESSION_USER, id: MOCK_AUDIT_LOG.actor_id! };
    setup();
    signedIn = null;

    expect(screen.getByText('Me')).toBeInTheDocument();
    expect(screen.queryByText(MOCK_USER.name)).not.toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
  });

  test('labels a row without an actor as the system, with blanks', () => {
    setup([MOCK_AUDIT_LOG_DENIED]);

    expect(screen.getByText('System')).toBeInTheDocument();
    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  test("shows a deleted account's id, not the system", () => {
    setup([{ ...MOCK_AUDIT_LOG, actor_id: 'u-gone', actor_name: null }]);

    expect(screen.getByText('u-gone')).toBeInTheDocument();
    expect(screen.queryByText('System')).not.toBeInTheDocument();
  });

  test('shows a blank for changes that list no field', () => {
    setup([{ ...MOCK_AUDIT_LOG, changes: {} }]);

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'venue' }),
    ).not.toBeInTheDocument();
  });

  test('filters by outcome', () => {
    setup(undefined, { status: [AuditStatus.FORBIDDEN] });

    expect(screen.queryByTitle('matches.delete')).not.toBeInTheDocument();
    expect(screen.getByTitle('roster.create')).toBeInTheDocument();
  });

  test('filters by actor, with system jobs as `system`', () => {
    setup(undefined, { actor: ['system'] });

    expect(screen.queryByTitle('matches.delete')).not.toBeInTheDocument();
    expect(screen.getByTitle('roster.create')).toBeInTheDocument();
  });

  test('filters by action', () => {
    setup(undefined, { action: ['matches.delete'] });

    expect(screen.getByTitle('matches.delete')).toBeInTheDocument();
    expect(screen.queryByTitle('roster.create')).not.toBeInTheDocument();
  });

  test('shows the reason and the team rule version', () => {
    setup([
      {
        ...MOCK_AUDIT_LOG,
        reason: 'Added twice',
        rule_version: new Date('2026-11-01T00:00:00Z'),
      },
    ]);

    expect(screen.getByText('Reason: Added twice')).toBeInTheDocument();
    expect(screen.getByText(/Judged by the team rule of/)).toBeInTheDocument();
  });

  test('searches the record id, with the match highlighted', () => {
    const q = MOCK_LOCATION.location_id.slice(0, 4);
    setup(undefined, { q });

    expect(screen.getByTitle('matches.delete')).toBeInTheDocument();
    expect(screen.queryByTitle('roster.create')).not.toBeInTheDocument();
    expect(screen.getByText(q).tagName).toBe('MARK');
  });

  test('leaves who, page and action to the filters', () => {
    [MOCK_USER.name, 'Matches', 'Delete'].forEach((q) => {
      const { unmount } = setup(undefined, { q });
      expect(screen.queryByTitle('matches.delete')).not.toBeInTheDocument();
      unmount();
    });
  });

  test('says when only the newest rows are shown', () => {
    setup(
      Array.from({ length: AUDIT_LOG_LIMIT }, (_, index) => ({
        ...MOCK_AUDIT_LOG,
        audit_id: `a-${index}`,
      })),
    );

    expect(
      screen.getByText(/Showing the newest 1,?000 entries/),
    ).toBeInTheDocument();
  });

  test('shows the empty state', () => {
    setup([]);

    expect(
      screen.getByText('Nothing recorded in these dates.'),
    ).toBeInTheDocument();
  });
});
