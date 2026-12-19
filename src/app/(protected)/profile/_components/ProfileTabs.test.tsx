import type { ProfileSection } from '@/utils/constants';

import {
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import ProfileTabs from './ProfileTabs';

describe('ProfileTabs', () => {
  const mockSetSearchParams = vi.fn();

  setupTestLifecycle();

  const setup = (
    section: ProfileSection = 'profile',
    performance: React.ReactNode = <div>Performance panel</div>,
  ) => {
    mockUseQueryStates({ section }, mockSetSearchParams);

    return renderWithUI(
      <ProfileTabs
        profile={<div>Profile panel</div>}
        performance={performance}
      />,
    );
  };

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('opens the tab named in the URL', () => {
    setup('performance');

    expect(screen.getByRole('tab', { name: 'Performance' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Performance panel')).toBeVisible();
  });

  test('switches tabs on the client', async () => {
    const { user } = setup();

    await user.click(screen.getByRole('tab', { name: 'Performance' }));

    expect(mockSetSearchParams).toHaveBeenCalledWith({
      section: 'performance',
    });
  });

  test('shows only the profile, without tabs, when performance is hidden', () => {
    setup('performance', false);

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByText('Profile panel')).toBeVisible();
    expect(screen.queryByText('Performance panel')).not.toBeInTheDocument();
  });
});
