import { loadAuditLogFilters } from '@/lib/nuqs';

import { getAuditLogs } from '@/actions/audit-log';
import { MOCK_AUDIT_RANGE } from '@/test/mocks/audit';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import AuditLogsPage, { generateMetadata } from './page';

vi.mock('@/actions/audit-log', () => ({
  getAuditLogs: vi.fn(),
}));
vi.mock('@/lib/nuqs', () => ({ loadAuditLogFilters: vi.fn() }));

vi.mock('./_components/AuditLogHeader', () => ({
  default: () => <div data-testid="header" />,
}));
vi.mock('./_components/AuditLogFilters', () => ({
  default: () => <div data-testid="filters" />,
}));
vi.mock('./_components/AuditLogTable', () => ({
  default: ({ logs }: { logs: Array<unknown> }) => (
    <div data-testid="table">{logs.length}</div>
  ),
}));

describe('AuditLogsPage', () => {
  const render = async () =>
    renderWithUI(
      await AuditLogsPage({
        params: Promise.resolve({}),
        searchParams: Promise.resolve({}),
      } as Parameters<typeof AuditLogsPage>[0]),
    );

  setupTestLifecycle();

  beforeEach(() => {
    vi.mocked(loadAuditLogFilters).mockResolvedValue(MOCK_AUDIT_RANGE as never);
    vi.mocked(getAuditLogs).mockResolvedValue([{ audit_id: '1' }] as never);
  });

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toBe('Audit Logs');
  });

  test('should be accessible', async () => {
    const { container } = await render();

    await expectNoA11yViolations(container);
  });

  test('reads the rows for the filtered dates', async () => {
    await render();

    expect(getAuditLogs).toHaveBeenCalledWith(MOCK_AUDIT_RANGE);
    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('filters')).toBeInTheDocument();
    expect(screen.getByTestId('table')).toHaveTextContent('1');
  });
});
