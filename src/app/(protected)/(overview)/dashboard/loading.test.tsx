import { mockUseQueryStates, renderWithUI, screen } from '@/test/utilities';

import DashboardLoading from './loading';

// Reads the session; its own test covers it.
vi.mock('./_components/overview/QuickActions', () => ({ default: () => null }));

describe('DashboardLoading', () => {
  test('renders the tabs with both sections skeletons', () => {
    mockUseQueryStates({
      from: '2026-01-01',
      to: '2026-12-31',
      tab: 'overview',
    });
    renderWithUI(<DashboardLoading />);

    expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('Coming Up')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /this year/i, hidden: true }),
    ).toBeInTheDocument();
  });
});
