import type { DashboardTab } from '@/utils/constants';

import { MOCK_DATE_RANGE } from '@/test/mocks/analytics';
import {
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import DashboardTabs from './DashboardTabs';

describe('DashboardTabs', () => {
  const mockSetSearchParams = vi.fn();

  setupTestLifecycle();

  const setup = (tab: DashboardTab = 'overview') => {
    mockUseQueryStates({ ...MOCK_DATE_RANGE, tab }, mockSetSearchParams);

    return renderWithUI(
      <DashboardTabs
        overview={<div>overview panel</div>}
        analytics={<div>analytics panel</div>}
      />,
    );
  };

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('renders the Overview and Analytics tabs', () => {
    setup();

    expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Analytics' })).toBeInTheDocument();
  });

  test('renders both sections, marking the open tab', () => {
    const { container } = setup('analytics');

    expect(screen.getByRole('tab', { name: 'Analytics' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('overview panel')).toBeInTheDocument();
    expect(screen.getByText('analytics panel')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-section]')).toHaveLength(2);
  });

  test('names each section after its tab', () => {
    setup();

    const tab = screen.getByRole('tab', { name: 'Overview' });
    const panel = screen.getByRole('tabpanel', { name: 'Overview' });

    expect(panel).toHaveTextContent('overview panel');
    expect(tab).toHaveAttribute('aria-controls', panel.id);
  });

  test('switches tabs in the URL without a server round-trip', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('tab', { name: 'Analytics' }));

    expect(mockSetSearchParams).toHaveBeenCalledWith(
      { tab: 'analytics' },
      { shallow: true },
    );
  });
});
