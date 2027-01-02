import { renderWithUI, screen } from '@/test/utilities';

import ListPageSkeleton, {
  StatsSkeleton,
  TableSkeleton,
  TitleSkeleton,
} from './PageSkeleton';

describe('PageSkeleton', () => {
  test('renders the real page title and hides the action buttons', () => {
    renderWithUI(<TitleSkeleton title="Matches" actions={['Add']} />);

    expect(
      screen.getByRole('heading', { name: /Matches/ }),
    ).toBeInTheDocument();
    // The button only reserves its size inside the skeleton.
    expect(screen.getByText('Add').closest('.chakra-skeleton')).not.toBeNull();
  });

  test('renders only the action placeholders without a title', () => {
    renderWithUI(<TitleSkeleton actions={['Add']} iconActions={['Guide']} />);

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByText('Add').closest('.chakra-skeleton')).not.toBeNull();
  });

  test('renders one placeholder card per stat', () => {
    const { container } = renderWithUI(<StatsSkeleton count={5} />);

    expect(container.querySelectorAll('.chakra-stat__root')).toHaveLength(5);
  });

  test('renders one bar for the header and for each row', () => {
    renderWithUI(<TableSkeleton rows={4} />);

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.querySelectorAll('.chakra-skeleton')).toHaveLength(1);
    }
  });

  test('omits the stats when the list page has none', () => {
    const { container } = renderWithUI(<ListPageSkeleton title="Teams" />);

    expect(container.querySelector('.chakra-stat__root')).toBeNull();
    expect(screen.getAllByRole('row')).toHaveLength(6);
  });

  test('renders stat placeholders when the list page has some', () => {
    const { container } = renderWithUI(
      <ListPageSkeleton title="Assets" stats={3} />,
    );

    expect(container.querySelectorAll('.chakra-stat__root')).toHaveLength(3);
  });
});
