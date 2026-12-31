import { loadPeriodicTestingFilters } from '@/lib/nuqs';

import { getTestDates, getTestResult } from '@/actions/test-result';
import {
  MOCK_TEST_RESULT_DATE,
  MOCK_TEST_RESULT_RESPONSE,
} from '@/test/mocks/periodic-testing';
import { expectNoA11yViolations, renderWithUI, screen } from '@/test/utilities';

import PeriodicTestingPage, { generateMetadata } from './page';

vi.mock('@/actions/test-result', () => ({
  getTestResult: vi.fn(),
  getTestDates: vi.fn(),
}));

vi.mock('@/lib/nuqs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/nuqs')>()),
  loadPeriodicTestingFilters: vi.fn(),
}));

// Covered by their own tests; render markers and capture the props
const propsSpy = {
  stats: undefined as unknown,
  filters: undefined as unknown,
  matrix: undefined as unknown,
};

vi.mock('./_components/TestingHeader', () => ({
  default: () => <div data-testid="header" />,
}));
vi.mock('./_components/TestingStats', () => ({
  default: (props: unknown) => {
    propsSpy.stats = props;
    return <div data-testid="stats" />;
  },
}));
vi.mock('./_components/TestingFilters', () => ({
  default: (props: unknown) => {
    propsSpy.filters = props;
    return <div data-testid="filters" />;
  },
}));
vi.mock('./_components/PlayerPerformanceMatrix', () => ({
  default: (props: unknown) => {
    propsSpy.matrix = props;
    return <div data-testid="matrix" />;
  },
}));

const MOCK_DATE = MOCK_TEST_RESULT_DATE;

describe('PeriodicTestingPage', () => {
  const mockLoadFilters = vi.mocked(loadPeriodicTestingFilters);
  const mockGetResult = vi.mocked(getTestResult);
  const mockGetDates = vi.mocked(getTestDates);

  const setup = async (searchParams: Record<string, unknown> = {}) => {
    const searchParamsPromise = Promise.resolve(searchParams);
    const props = {
      params: Promise.resolve({}),
      searchParams: searchParamsPromise,
    } as Parameters<typeof PeriodicTestingPage>[0];

    const ui = await PeriodicTestingPage(props);

    return { ...renderWithUI(ui), searchParamsPromise };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockLoadFilters.mockResolvedValue({
      q: '',
      page: 1,
      date: MOCK_DATE,
      type: [],
    });
    mockGetResult.mockResolvedValue(MOCK_TEST_RESULT_RESPONSE);
    mockGetDates.mockResolvedValue([MOCK_DATE]);
  });

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toBe('Periodic Testing');
    expect(metadata.description).toBe(
      'Performance testing and analytics for team players',
    );
  });

  test('should be accessible', async () => {
    const { container } = await setup();

    await expectNoA11yViolations(container);
  });

  test('renders every section', async () => {
    await setup();

    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('stats')).toBeInTheDocument();
    expect(screen.getByTestId('filters')).toBeInTheDocument();
    expect(screen.getByTestId('matrix')).toBeInTheDocument();
  });

  test('loads filters from the incoming search params', async () => {
    const { searchParamsPromise } = await setup({ date: MOCK_DATE });

    expect(mockLoadFilters).toHaveBeenCalledWith(searchParamsPromise);
  });

  test('fetches the result for the resolved date and the available dates', async () => {
    await setup();

    expect(mockGetResult).toHaveBeenCalledWith(MOCK_DATE);
    expect(mockGetDates).toHaveBeenCalled();
  });

  test('derives the stats from the fetched result', async () => {
    await setup();

    expect(propsSpy.stats).toEqual({
      stats: {
        completed_tests: MOCK_TEST_RESULT_RESPONSE.headers.length,
        total_players: MOCK_TEST_RESULT_RESPONSE.players.length,
      },
    });
  });

  test('passes the dates to the filters', async () => {
    await setup();

    expect(propsSpy.filters).toEqual({
      dates: [MOCK_DATE],
      date: MOCK_DATE,
    });
  });

  test('opens the most recent test day when no date is picked', async () => {
    mockLoadFilters.mockResolvedValue({ q: '', page: 1, date: '', type: [] });
    mockGetDates.mockResolvedValue(['2026-02-20', MOCK_DATE]);

    await setup();

    expect(mockGetResult).toHaveBeenCalledWith('2026-02-20');
    expect(propsSpy.filters).toMatchObject({ date: '2026-02-20' });
    expect(propsSpy.matrix).toMatchObject({ date: '2026-02-20' });
  });

  test('asks for no date when there are no results yet', async () => {
    mockLoadFilters.mockResolvedValue({ q: '', page: 1, date: '', type: [] });
    mockGetDates.mockResolvedValue([]);

    await setup();

    expect(mockGetResult).toHaveBeenCalledWith('');
  });

  test('passes the fetched result to the matrix', async () => {
    await setup();

    expect(propsSpy.matrix).toEqual({
      result: MOCK_TEST_RESULT_RESPONSE,
      date: MOCK_DATE,
    });
  });
});
