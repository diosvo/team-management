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
  default: () => <div data-testid="breadcrumbs" />,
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

  test('renders the breadcrumb trail', () => {
    setup();

    expect(screen.getByTestId('breadcrumbs')).toBeInTheDocument();
  });

  test('places the logo between the mobile menu and the trail', () => {
    setup();

    const logo = screen.getByAltText('Text Logo');

    expect(
      screen.getByTestId('mobile-sidebar').parentElement!.nextElementSibling,
    ).toBe(logo);
    expect(logo.nextElementSibling).toContainElement(
      screen.getByTestId('breadcrumbs'),
    );
  });
});
