import usePermissions from '@/hooks/use-permissions';
import {
  createPermissionsMock,
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
  within,
} from '@/test/utilities';

import Sidebar, { SidebarToggle } from './Sidebar';

const { mockUseLinkStatus, mockUsePathname } = vi.hoisted(() => ({
  mockUseLinkStatus: vi.fn(() => ({ pending: false })),
  mockUsePathname: vi.fn(() => '/'),
}));

// Spreads the rest so `asChild` props (aria-label, class) reach the anchor.
vi.mock('next/link', () => ({
  default: ({ children, ...props }: React.ComponentProps<'a'>) => (
    <a {...props}>{children}</a>
  ),
  useLinkStatus: mockUseLinkStatus,
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: mockUsePathname,
}));

vi.mock('@/hooks/use-permissions', () => ({ default: vi.fn() }));

// The dialog has its own suite; the footer only has to mount it.
vi.mock('@/components/FeedbackDialog', () => ({
  default: () => <button aria-label="Suggestions + feedback + ideas" />,
}));

// Add a disabled test-only item to cover the disabled-item path.
vi.mock('../_helpers/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../_helpers/utils')>();
  const { FileText } = await import('lucide-react');

  return {
    ...actual,
    SIDEBAR_GROUP: [
      ...actual.SIDEBAR_GROUP,
      {
        title: 'club',
        items: [{ icon: FileText, resource: 'profile', disabled: true }],
      },
    ],
  };
});

/** Allow only the given resources through `can()` */
const only =
  (...resources: string[]) =>
  (resource: string) =>
    resources.includes(resource);

const getLink = (name: RegExp | string) => screen.getByRole('link', { name });
const queryLink = (name: RegExp | string) =>
  screen.queryByRole('link', { name });

const onToggle = vi.fn();

/** `toggle` decides whether the collapse button is composed in, as the desktop rail does. */
const buildSidebar = ({
  isExpanded = true,
  toggle = true,
}: Partial<{ isExpanded: boolean; toggle: boolean }> = {}) => (
  <Sidebar isExpanded={isExpanded}>
    {toggle ? (
      <SidebarToggle isExpanded={isExpanded} onToggle={onToggle} />
    ) : null}
  </Sidebar>
);

describe('Sidebar', () => {
  const mockUsePermissions = vi.mocked(usePermissions);

  const setup = ({
    can = () => true,
    isExpanded = true,
    toggle = true,
    pathname = '/',
    pending = false,
  }: Partial<{
    can: (resource: string, action?: string) => boolean;
    isExpanded: boolean;
    toggle: boolean;
    pathname: string;
    pending: boolean;
  }> = {}) => {
    mockUsePermissions.mockReturnValue(createPermissionsMock({ can }));
    mockUsePathname.mockReturnValue(pathname);
    mockUseLinkStatus.mockReturnValue({ pending });
    return renderWithUI(buildSidebar({ isExpanded, toggle }));
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  describe('permission filtering', () => {
    test('renders only nav items the user can view', () => {
      setup({ can: only('dashboard') });

      expect(getLink(/dashboard/i)).toBeInTheDocument();
      expect(queryLink(/roster/i)).not.toBeInTheDocument();
    });

    test('renders no nav links when user has no nav permissions', () => {
      setup({ can: () => false });

      expect(screen.queryAllByRole('link')).toHaveLength(0);
    });

    test('renders all items when the user has full access', () => {
      setup();

      expect(getLink(/dashboard/i)).toBeInTheDocument();
      expect(getLink(/team rule/i)).toBeInTheDocument();
    });

    test('only shows groups with visible items', () => {
      setup({ can: only('dashboard', 'periodic-testing') });

      expect(screen.getByText('Training & Competition')).toBeInTheDocument();
      expect(screen.queryByText('Team Management')).not.toBeInTheDocument();
    });

    test('titles the top-level pages "Overview"', () => {
      setup({ can: only('dashboard', 'reports') });

      expect(screen.getByText('Overview')).toBeInTheDocument();
      expect(getLink(/dashboard/i)).toBeInTheDocument();
      expect(getLink(/reports/i)).toBeInTheDocument();
    });

    test('renders items under their respective groups', () => {
      setup();

      const group = (title: string) =>
        within(screen.getByText(title).parentElement!.parentElement!);

      expect(
        group('Team Management').getByRole('link', { name: /roster/i }),
      ).toBeInTheDocument();
      expect(
        group('Basketball Directory').getByRole('link', {
          name: 'Opponent Teams',
        }),
      ).toBeInTheDocument();
    });

    test('keeps Administration under Club Management', () => {
      setup({ can: only('accounts') });

      const club =
        screen.getByText('Club Management').parentElement!.parentElement!;
      expect(
        within(club).getByRole('button', { name: 'Administration' }),
      ).toBeInTheDocument();
    });
  });

  describe('nav items', () => {
    test.each([
      ['team-rule', /team rule/i],
      ['periodic-testing', /periodic testing/i],
    ])('formats "%s" as a title-case label', (resource, label) => {
      setup({ can: only(resource) });

      expect(getLink(label)).toBeInTheDocument();
    });

    test('links point to the resource route', () => {
      setup({ can: only('dashboard', 'roster') });

      expect(getLink(/dashboard/i)).toHaveAttribute('href', '/dashboard');
      expect(getLink(/roster/i)).toHaveAttribute('href', '/roster');
    });

    test.each(['/dashboard', '/roster'])(
      'renders the link regardless of active pathname (%s)',
      (pathname) => {
        setup({ can: only('dashboard'), pathname });

        expect(getLink(/dashboard/i)).toBeInTheDocument();
      },
    );

    test('keeps the link when pathname changes', () => {
      const { rerender } = setup({
        can: only('dashboard'),
        pathname: '/dashboard',
      });
      expect(getLink(/dashboard/i)).toBeInTheDocument();

      mockUsePathname.mockReturnValue('/roster');
      rerender(buildSidebar());

      expect(getLink(/dashboard/i)).toBeInTheDocument();
    });
  });

  describe('sub-pages', () => {
    const toggleFor = (label: string) =>
      screen.getByRole('button', { name: `${label} pages` });

    const currentLinks = () =>
      screen
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page');

    test.each([
      ['training', 'Training', /templates/i],
      ['periodic-testing', 'Periodic Testing', /progression/i],
    ])('folds the %s sub-pages by default', (resource, label, subPage) => {
      setup({ can: only(resource) });

      expect(toggleFor(label)).toHaveAttribute('aria-expanded', 'false');
      expect(queryLink(subPage)).not.toBeInTheDocument();
    });

    test('shows sub-pages while their section is unfolded', async () => {
      const { user } = setup({ can: only('periodic-testing') });

      await user.click(toggleFor('Periodic Testing'));

      expect(toggleFor('Periodic Testing')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(getLink(/periodic testing/i)).toHaveAttribute(
        'href',
        '/periodic-testing',
      );
      expect(getLink(/progression/i)).toHaveAttribute(
        'href',
        '/periodic-testing/progression',
      );
      expect(getLink(/test types/i)).toHaveAttribute(
        'href',
        '/periodic-testing/test-types',
      );

      await user.click(toggleFor('Periodic Testing'));

      expect(toggleFor('Periodic Testing')).toHaveAttribute(
        'aria-expanded',
        'false',
      );
      expect(queryLink(/progression/i)).not.toBeInTheDocument();
    });

    test('marks the open sub-page, not its parent, as current', () => {
      setup({
        can: only('periodic-testing'),
        pathname: '/periodic-testing/progression',
      });

      expect(toggleFor('Periodic Testing')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(currentLinks()).toEqual([getLink(/progression/i)]);
      expect(getLink(/periodic testing/i)).not.toHaveAttribute('aria-current');
    });

    test('hides sub-pages the user cannot open', async () => {
      const { user } = setup({
        can: (resource, action) =>
          resource === 'periodic-testing' && action === 'view',
      });

      await user.click(toggleFor('Periodic Testing'));

      expect(getLink(/progression/i)).toBeInTheDocument();
      expect(queryLink(/test types/i)).not.toBeInTheDocument();
    });

    test('has no toggle on items without sub-pages', () => {
      setup({ can: only('dashboard') });

      expect(
        screen.queryByRole('button', { name: /pages$/ }),
      ).not.toBeInTheDocument();
    });

    test('hides sub-pages and the toggle on the collapsed rail', () => {
      setup({
        can: only('periodic-testing'),
        pathname: '/periodic-testing/progression',
        isExpanded: false,
      });

      expect(queryLink(/progression/i)).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /pages$/ }),
      ).not.toBeInTheDocument();
    });

    test.each([
      ['/periodic-testing', /periodic testing/i],
      ['/periodic-testing/add-result', /periodic testing/i],
      ['/periodic-testing/progression', /progression/i],
      ['/periodic-testing/progression/user-003', /progression/i],
      ['/periodic-testing/test-types', /test types/i],
    ])('marks only the closest item current on %s', (pathname, label) => {
      setup({ can: only('periodic-testing'), pathname });

      expect(currentLinks()).toEqual([getLink(label)]);
    });

    describe('Administration folder', () => {
      const folderRow = () =>
        screen.getByRole('button', { name: 'Administration' });

      test('is a toggle, not a link, open by default', async () => {
        const { user } = setup({ can: only('accounts') });

        expect(queryLink(/administration/i)).not.toBeInTheDocument();
        expect(folderRow()).toHaveAttribute('aria-expanded', 'true');
        expect(getLink(/accounts/i)).toHaveAttribute('href', '/accounts');
        expect(queryLink(/emails/i)).not.toBeInTheDocument();

        await user.click(folderRow());

        expect(folderRow()).toHaveAttribute('aria-expanded', 'false');
        expect(queryLink(/accounts/i)).not.toBeInTheDocument();
      });

      test('marks its open page as current', () => {
        setup({ can: only('emails'), pathname: '/emails' });

        expect(folderRow()).toHaveAttribute('aria-expanded', 'true');
        expect(currentLinks()).toEqual([getLink(/emails/i)]);
      });

      test('is hidden when none of its pages are allowed', () => {
        setup({ can: only('teams', 'leagues', 'locations') });

        expect(getLink(/teams/i)).toHaveAttribute('href', '/teams');
        expect(getLink(/leagues/i)).toHaveAttribute('href', '/leagues');
        expect(getLink(/locations/i)).toHaveAttribute('href', '/locations');
        expect(
          screen.queryByRole('button', { name: 'Administration' }),
        ).not.toBeInTheDocument();
      });

      test('links to its first allowed page on the collapsed rail', () => {
        setup({
          can: only('emails', 'accounts'),
          pathname: '/accounts',
          isExpanded: false,
        });

        expect(getLink(/administration/i)).toHaveAttribute('href', '/emails');
        expect(getLink(/administration/i)).not.toHaveAttribute('aria-current');
        expect(queryLink(/accounts/i)).not.toBeInTheDocument();
      });
    });

    test('unfolds when the route moves to a sub-page', () => {
      const { rerender } = setup({
        can: only('periodic-testing'),
        pathname: '/roster',
      });

      mockUsePathname.mockReturnValue('/periodic-testing/progression');
      rerender(buildSidebar());

      expect(currentLinks()).toEqual([getLink(/progression/i)]);
    });

    test('stays folded by the user when the route moves to a sub-page', async () => {
      const { user, rerender } = setup({
        can: only('periodic-testing'),
        pathname: '/periodic-testing/progression',
      });
      await user.click(toggleFor('Periodic Testing'));

      mockUsePathname.mockReturnValue('/periodic-testing/test-types');
      rerender(buildSidebar());

      expect(toggleFor('Periodic Testing')).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    });

    test('keeps the parent lit when its open sub-page is folded away', async () => {
      const { user } = setup({
        can: only('periodic-testing'),
        pathname: '/periodic-testing/progression',
      });

      await user.click(toggleFor('Periodic Testing'));

      expect(queryLink(/progression/i)).not.toBeInTheDocument();
      expect(currentLinks()).toEqual([]);
    });
  });

  describe('expanded / collapsed', () => {
    test('shows group titles and labels when expanded', () => {
      setup({ can: only('roster'), isExpanded: true });

      expect(screen.getByText('Team Management')).toBeInTheDocument();
      expect(getLink(/roster/i)).toHaveTextContent('Roster');
    });

    // `Visibility` keeps the label subtree mounted so collapsing does not remount it.
    test('keeps group titles and labels mounted but hidden when collapsed', () => {
      setup({ can: only('roster'), isExpanded: false });

      expect(screen.getByText('Team Management')).not.toBeVisible();
      expect(screen.getByText('Roster')).not.toBeVisible();
    });

    test('keeps the link reachable by name when collapsed', async () => {
      const { container } = setup({
        can: only('dashboard'),
        isExpanded: false,
      });

      expect(getLink(/dashboard/i)).toHaveAttribute('href', '/dashboard');
      await expectNoA11yViolations(container);
    });

    test('shows every group title when multiple groups are visible', () => {
      setup({ can: only('roster', 'teams') });

      expect(screen.getByText('Team Management')).toBeInTheDocument();
      expect(screen.getByText('Basketball Directory')).toBeInTheDocument();
    });
  });

  describe('disabled items', () => {
    test('renders as a disabled button instead of a link', () => {
      setup({ can: only('profile') });

      expect(queryLink(/profile/i)).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /profile/i, hidden: true }),
      ).toBeDisabled();
    });

    test('still renders when the sidebar is collapsed', () => {
      const { container } = setup({
        can: only('profile'),
        isExpanded: false,
      });

      expect(container.querySelector('button:disabled')).toBeInTheDocument();
    });
  });

  describe('toggle button', () => {
    test.each([
      [true, 'Collapse menu', 'Expand menu'],
      [false, 'Expand menu', 'Collapse menu'],
    ])(
      'isExpanded=%s labels the toggle "%s"',
      (isExpanded, label, otherLabel) => {
        setup({ isExpanded });

        expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
        expect(
          screen.queryByRole('button', { name: otherLabel }),
        ).not.toBeInTheDocument();
      },
    );

    test('calls onToggle when clicked', async () => {
      const { user } = setup({ isExpanded: true });

      await user.click(screen.getByRole('button', { name: 'Collapse menu' }));

      expect(onToggle).toHaveBeenCalledTimes(1);
    });

    test('updates its label when isExpanded changes', () => {
      const { rerender } = setup({ isExpanded: true });
      expect(
        screen.getByRole('button', { name: 'Collapse menu' }),
      ).toBeInTheDocument();

      rerender(buildSidebar({ isExpanded: false }));

      expect(
        screen.getByRole('button', { name: 'Expand menu' }),
      ).toBeInTheDocument();
    });

    test('is absent when not composed in, as in the mobile drawer', () => {
      setup({ toggle: false });

      expect(
        screen.queryByRole('button', { name: 'Collapse menu' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Expand menu' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('loading indicator', () => {
    test.each([
      { isExpanded: true, pending: false },
      { isExpanded: true, pending: true },
      { isExpanded: false, pending: true },
    ])('renders without error (%o)', (props) => {
      const { container } = setup({ can: only('dashboard'), ...props });

      expect(container).toBeInTheDocument();
    });
  });
});
