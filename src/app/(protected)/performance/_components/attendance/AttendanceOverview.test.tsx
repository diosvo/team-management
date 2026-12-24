import {
  MOCK_ATTENDANCE_OVERVIEW,
  MOCK_EMPTY_ATTENDANCE_OVERVIEW,
} from '@/test/mocks/performance';
import {
  expectNoA11yViolations,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';
import type { AttendanceOverview as AttendanceOverviewData } from '@/types/performance';

import AttendanceOverview from './AttendanceOverview';

// The chart is covered by its own test; capture the props it receives.
const chartProps = vi.fn();
vi.mock('../LazyCharts', () => ({
  AttendanceTrendChart: (props: unknown) => {
    chartProps(props);
    return <div data-testid="trend-chart" />;
  },
}));

describe('AttendanceOverview', () => {
  setupTestLifecycle();

  const setup = (data: Partial<AttendanceOverviewData> = {}) =>
    renderWithUI(
      <AttendanceOverview
        data={{ ...MOCK_ATTENDANCE_OVERVIEW, ...data }}
        subject="You"
      />,
    );

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container);
  });

  test('charts the monthly records for the subject', () => {
    setup();

    expect(screen.getByTestId('trend-chart')).toBeInTheDocument();
    expect(chartProps).toHaveBeenCalledWith({
      records: MOCK_ATTENDANCE_OVERVIEW.monthly,
      subject: 'You',
    });
  });

  test('breaks the sessions down into on time and absent', () => {
    setup();

    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveAttribute('aria-valuenow', '6');
    expect(bars[0]).toHaveAttribute('aria-valuemax', '10');
    expect(screen.getByText('On Time')).toBeInTheDocument();
    expect(screen.getByText('Absent')).toBeInTheDocument();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();
  });

  test('compares the last weeks with the ones before', () => {
    const { container } = setup();

    expect(container).toHaveTextContent(
      'Monthly attendance against the team. 90% in the last 4 weeks vs 70% before.',
    );
  });

  test('lists the absence reasons, naming a missing one', () => {
    setup();

    expect(screen.getByText('Reasons for absences')).toBeInTheDocument();
    const [sick, unknown] = screen.getAllByRole('listitem');
    expect(sick).toHaveTextContent('Sick2');
    expect(unknown).toHaveTextContent('Unknown1');
  });

  test('renders the empty states when nothing was recorded', () => {
    renderWithUI(
      <AttendanceOverview
        data={MOCK_EMPTY_ATTENDANCE_OVERVIEW}
        subject="Jane"
      />,
    );

    expect(screen.queryByTestId('trend-chart')).not.toBeInTheDocument();
    expect(screen.getByText('No attendance records')).toBeInTheDocument();
    expect(
      screen.getByText('Monthly attendance against the team'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Reasons for absences')).not.toBeInTheDocument();
  });
});
