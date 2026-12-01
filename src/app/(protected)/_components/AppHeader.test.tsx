import { expectNoA11yViolations, renderWithUI, screen } from '@/test/utilities';

import AppHeader from './AppHeader';

vi.mock('./GlobalSearch', () => ({
  default: () => <div data-testid="global-search" />,
}));

vi.mock('./AccountMenu', () => ({
  default: () => <div data-testid="account-menu" />,
}));

vi.mock('./MobileSidebar', () => ({
  default: () => <div data-testid="mobile-sidebar" />,
}));

vi.mock('./Breadcrumbs', () => ({
  default: ({ compact }: { compact?: boolean }) => (
    <div data-testid={compact ? 'breadcrumbs-compact' : 'breadcrumbs'} />
  ),
}));

vi.mock('@/assets/images/header-logo.webp', () => ({
  default: { src: '/mock-logo.webp', height: 40, width: 192, blurDataURL: '' },
}));

describe('AppHeader', () => {
  const setup = () => renderWithUI(<AppHeader />);

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('renders the logo with the correct alt text', () => {
    setup();

    const logo = screen.getByAltText('Text Logo');

    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute('src', '/mock-logo.webp');
  });

  test('renders the AccountMenu', () => {
    setup();

    expect(screen.getByTestId('account-menu')).toBeInTheDocument();
  });

  test('renders the GlobalSearch before the AccountMenu', () => {
    setup();

    const search = screen.getByTestId('global-search');

    expect(search.nextElementSibling).toBe(screen.getByTestId('account-menu'));
  });

  test('renders the MobileSidebar', () => {
    setup();

    expect(screen.getByTestId('mobile-sidebar')).toBeInTheDocument();
  });

  test('renders the small icon logo for mobile', () => {
    setup();

    expect(screen.getByAltText('Saigon Rovers logo')).toHaveAttribute(
      'src',
      expect.stringContaining('icon.png'),
    );
  });

  test('renders the compact path for mobile and the full trail for desktop', () => {
    setup();

    expect(screen.getByTestId('breadcrumbs-compact')).toBeInTheDocument();
    expect(screen.getByTestId('breadcrumbs')).toBeInTheDocument();
  });

  test('places the mobile menu right after the icon logo', () => {
    setup();

    expect(screen.getByAltText('Saigon Rovers logo').nextElementSibling).toBe(
      screen.getByTestId('mobile-sidebar'),
    );
  });
});
