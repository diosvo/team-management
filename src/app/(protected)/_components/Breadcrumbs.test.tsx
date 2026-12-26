import { useParams, usePathname } from 'next/navigation';

import BreadcrumbProvider, { BreadcrumbName } from '@/providers/breadcrumb';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import Breadcrumbs from './Breadcrumbs';

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));

vi.mock('next/navigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/navigation')>();
  return {
    ...actual,
    useParams: vi.fn(() => ({})),
    usePathname: vi.fn(() => '/'),
  };
});

describe('Breadcrumbs', () => {
  const mockUsePathname = vi.mocked(usePathname);

  const setup = (
    pathname = '/',
    { id, named }: { id?: string; named?: { id: string; name: string } } = {},
  ) => {
    mockUsePathname.mockReturnValue(pathname);
    vi.mocked(useParams).mockReturnValue(id ? { id } : {});
    return renderWithUI(
      <BreadcrumbProvider>
        <Breadcrumbs />
        {named && <BreadcrumbName {...named} />}
      </BreadcrumbProvider>,
    );
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup('/roster');

    await expectNoA11yViolations(container);
  });

  test('renders nothing when at the root path', () => {
    const { container } = setup('/');

    expect(container).toBeEmptyDOMElement();
  });

  test('renders a single segment as the current crumb with no href', () => {
    setup('/roster');

    const crumb = screen.getByText('Roster');
    expect(crumb).toHaveAttribute('aria-current', 'page');
    expect(crumb).not.toHaveAttribute('href');
  });

  test('renders intermediate segments as links pointing to their cumulative path', () => {
    setup('/roster/details');

    const link = screen.getByRole('link', { name: /roster/i });
    expect(link).toHaveAttribute('href', '/roster');
  });

  test('renders the last segment as the current crumb without an href', () => {
    setup('/roster/details');

    const crumb = screen.getByText('Details');
    expect(crumb).toHaveAttribute('aria-current', 'page');
    expect(crumb).not.toHaveAttribute('href');
  });

  test('formats hyphenated segments into title case', () => {
    setup('/periodic-testing/results');

    expect(screen.getByText('Periodic Testing')).toBeInTheDocument();
    expect(screen.getByText('Results')).toBeInTheDocument();
  });

  test('renders separators between crumbs', () => {
    const { container } = setup('/roster/details');

    // One separator between two crumbs.
    expect(
      container.querySelectorAll('[aria-hidden="true"]').length,
    ).toBeGreaterThanOrEqual(1);
  });

  test('shows only "Profile" on /profile/[id]', () => {
    setup('/profile/user-1', { id: 'user-1' });

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Profile')).toHaveAttribute('aria-current', 'page');
  });

  test('drops the name once the page that set it is left', () => {
    const { rerender } = setup('/periodic-testing/progression/user-1', {
      id: 'user-1',
      named: { id: 'user-1', name: 'Alice' },
    });
    expect(screen.getByText('Alice')).toBeInTheDocument();

    mockUsePathname.mockReturnValue('/profile/user-1');
    rerender(
      <BreadcrumbProvider>
        <Breadcrumbs />
      </BreadcrumbProvider>,
    );

    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(['Profile']);
  });

  test('shows the name set for the id as the current crumb', () => {
    setup('/periodic-testing/progression/user-1', {
      id: 'user-1',
      named: { id: 'user-1', name: 'Alice' },
    });

    expect(screen.getByText('Alice')).toHaveAttribute('aria-current', 'page');
  });

  test.each([
    ['no name is set', undefined],
    ['the name belongs to another id', { id: 'user-2', name: 'Bob' }],
  ])('hides the id when %s', (_, named) => {
    setup('/periodic-testing/progression/user-1', { id: 'user-1', named });

    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(['Periodic Testing', 'Progression']);
  });

  test('ignores empty segments from trailing or duplicate slashes', () => {
    setup('/roster//details/');

    expect(screen.getByRole('link', { name: /roster/i })).toHaveAttribute(
      'href',
      '/roster',
    );
    expect(screen.getByText('Details')).toBeInTheDocument();
  });
});
