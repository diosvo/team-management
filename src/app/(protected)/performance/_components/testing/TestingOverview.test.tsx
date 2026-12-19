import { createTestType } from '@/test/mocks/performance';
import {
  MOCK_TEST_TYPE,
  MOCK_TEST_TYPE_2,
} from '@/test/mocks/periodic-testing';
import {
  enumText,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';
import type {
  TestingOverview as TestingOverviewData,
  TestTypeProgress,
} from '@/types/performance';

import TestingOverview from './TestingOverview';

// Stubs the lazy chart.
vi.mock('../LazyCharts', () => ({
  TestProgressChart: ({
    type,
    subject,
  }: {
    type: TestTypeProgress;
    subject: string;
  }) => (
    <div data-testid="progress-chart">
      {type.name} · {subject}
    </div>
  ),
}));

const SPRINT = MOCK_TEST_TYPE.name;
const JUMP = MOCK_TEST_TYPE_2.name;

describe('TestingOverview', () => {
  setupTestLifecycle();

  const setup = (data: Partial<TestingOverviewData>, test?: string) => {
    const setParams = mockUseQueryStates({ test });
    const result = renderWithUI(
      <TestingOverview
        data={{ types: [], tests_taken: 0, last_tested: null, ...data }}
        subject="You"
      />,
    );
    return { ...result, setParams };
  };

  test('shows the empty state when there are no test results', () => {
    setup({});

    expect(screen.getByText('Fitness Tests')).toBeInTheDocument();
    expect(screen.getByText('No test results yet')).toBeInTheDocument();
  });

  test('selects the first test by default and describes its direction', () => {
    setup(
      {
        types: [
          createTestType(SPRINT, {}, { lower_is_better: true }),
          createTestType(JUMP),
        ],
        last_tested: '2026-08-08',
      },
      'Unknown',
    );

    expect(screen.getByText(/^Last tested .* pick a test/)).toBeInTheDocument();
    expect(screen.getByTestId('progress-chart')).toHaveTextContent(
      `${SPRINT} · You`,
    );
    expect(
      screen.getByText(
        `${SPRINT} (${enumText('testTypeUnit', 'seconds')}) · lower is better · dashed line is the team average on the same day`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: new RegExp(SPRINT) }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: new RegExp(JUMP) }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  test('charts the test from the URL and selects another on click', async () => {
    const { setParams, user } = setup(
      { types: [createTestType(SPRINT), createTestType(JUMP)] },
      JUMP,
    );

    expect(screen.getByTestId('progress-chart')).toHaveTextContent(JUMP);
    expect(
      screen.getByText(/higher is better · dashed line/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Last tested/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: new RegExp(SPRINT) }));

    expect(setParams).toHaveBeenCalledWith({ test: SPRINT });
  });

  test('shows each result with its team comparison', () => {
    setup({
      types: [
        createTestType('Up', { improvement_pct: 5 }),
        createTestType('Down', { improvement_pct: -3 }),
        createTestType(
          'New',
          { improvement_pct: null, team_avg: null, percentile: null },
          { lower_is_better: true },
        ),
      ],
    });

    expect(screen.getAllByText('Better than 50% of teammates')).toHaveLength(2);
    expect(screen.getAllByText('Team avg 9.5 · higher is better')).toHaveLength(
      2,
    );
    expect(
      screen.getByText('No teammates tested · lower is better'),
    ).toBeInTheDocument();
  });
});
