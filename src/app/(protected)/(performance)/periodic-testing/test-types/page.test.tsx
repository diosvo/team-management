import { canManageTestTypes, getTestTypes } from '@/actions/test-type';
import {
  MOCK_TEST_TYPE,
  MOCK_TEST_TYPE_2,
} from '@/test/mocks/periodic-testing';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';

import TestTypesPage, { generateMetadata } from './page';

vi.mock('@/actions/test-type', () => ({
  canManageTestTypes: vi.fn(),
  getTestTypes: vi.fn(),
}));

// Child components are covered by their own tests; render markers here and
// capture the props the page wires through to them.
const propsSpy = {
  table: undefined as unknown,
};

vi.mock('./_components/TestTypeHeader', () => ({
  default: () => <div data-testid="header" />,
}));
vi.mock('./_components/TestTypeFilters', () => ({
  default: () => <div data-testid="filters" />,
}));
vi.mock('./_components/TestTypeTable', () => ({
  default: (props: unknown) => {
    propsSpy.table = props;
    return <div data-testid="table" />;
  },
}));

describe('TestTypesPage', () => {
  const mockGetTestTypes = vi.mocked(getTestTypes);
  const mockCanManage = vi.mocked(canManageTestTypes);

  const setup = async (data = [MOCK_TEST_TYPE, MOCK_TEST_TYPE_2]) => {
    mockCanManage.mockResolvedValue(true);
    mockGetTestTypes.mockResolvedValue(data);

    return renderWithUI(await TestTypesPage());
  };

  setupTestLifecycle();

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe('Test Types');
    expect(metadata.description).toBe(
      'Manage and configure test types for periodic testing',
    );
  });

  test('should be accessible', async () => {
    const { container } = await setup();

    await expectNoA11yViolations(container);
  });

  test('renders every section', async () => {
    await setup();

    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('filters')).toBeInTheDocument();
    expect(screen.getByTestId('table')).toBeInTheDocument();
  });

  test('fetches the test types', async () => {
    await setup();

    expect(mockGetTestTypes).toHaveBeenCalled();
  });

  test('passes the fetched types to the table', async () => {
    await setup([MOCK_TEST_TYPE]);

    expect(propsSpy.table).toEqual({ data: [MOCK_TEST_TYPE] });
  });

  test('forbids players and guests who cannot manage test types', async () => {
    mockCanManage.mockResolvedValue(false);

    // `forbidden()` is mocked in the test setup to throw.
    await expect(TestTypesPage()).rejects.toThrow('FORBIDDEN');
    expect(mockGetTestTypes).not.toHaveBeenCalled();
  });
});
