import type { DashboardTab } from '@/utils/constants';
import { thisYear } from '@/utils/datetime';

import { loadDashboardFilters } from '@/lib/nuqs';

import { MOCK_DATE_RANGE } from '@/test/mocks/analytics';
import {
  renderWithUI,
  screen,
  setupTestLifecycle,
  within,
} from '@/test/utilities';
import type { DateRange } from '@/types/common';

import DashboardsPage, { generateMetadata } from './page';

vi.mock('@/lib/nuqs', () => ({
  loadDashboardFilters: vi.fn(),
}));

// Covered by their own tests; render markers and capture the props
const propsSpy = {
  periodSummary: undefined as unknown,
  matchesRate: undefined as unknown,
  attendanceTrend: undefined as unknown,
  ranking: undefined as unknown,
  absence: undefined as unknown,
};

vi.mock('./_components/overview/OverviewSections', () => ({
  NextMatchSection: () => <div>NextMatch</div>,
  TeamSummarySection: () => <div>TeamSummary</div>,
  ComingUpSection: () => <div>ComingUp</div>,
}));
vi.mock('./_components/overview/QuickActions', () => ({
  default: () => <div>QuickActions</div>,
}));
vi.mock('./_components/DashboardTabs', () => ({
  default: ({ overview, analytics }: Record<string, unknown>) => (
    <>
      <section aria-label="overview">{overview as never}</section>
      <section aria-label="analytics">{analytics as never}</section>
    </>
  ),
}));
vi.mock('./_components/analytics/DashboardFilters', () => ({
  default: () => <div>DashboardFilters</div>,
}));
vi.mock('./_components/analytics/AnalyticsSections', () => ({
  PeriodSummarySection: (props: unknown) => {
    propsSpy.periodSummary = props;
    return <div>PeriodSummary</div>;
  },
  MatchesRateSection: (props: unknown) => {
    propsSpy.matchesRate = props;
    return <div>MatchesRate</div>;
  },
  AttendanceTrendSection: (props: unknown) => {
    propsSpy.attendanceTrend = props;
    return <div>AttendanceTrend</div>;
  },
  PlayerAttendanceRankingSection: (props: unknown) => {
    propsSpy.ranking = props;
    return <div>PlayerAttendanceRanking</div>;
  },
  AbsenceReasonsBreakdownSection: (props: unknown) => {
    propsSpy.absence = props;
    return <div>AbsenceReasonsBreakdown</div>;
  },
}));

describe('DashboardsPage', () => {
  const mockLoadFilters = vi.mocked(loadDashboardFilters);

  const setup = async (
    tab: DashboardTab = 'overview',
    range: DateRange = thisYear(),
  ) => {
    mockLoadFilters.mockResolvedValue({ ...range, page: 1, q: '', tab });

    return renderWithUI(
      await DashboardsPage({ searchParams: Promise.resolve({}) } as never),
    );
  };

  setupTestLifecycle();

  test('exposes page metadata', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toBe('Dashboard');
  });

  test('renders the overview cards', async () => {
    await setup();

    const overview = screen.getByRole('region', { name: 'overview' });
    for (const name of [
      'NextMatch',
      'TeamSummary',
      'QuickActions',
      'ComingUp',
    ]) {
      expect(within(overview).getByText(name)).toBeInTheDocument();
    }
    expect(
      within(overview).queryByText('DashboardFilters'),
    ).not.toBeInTheDocument();
  });

  test('renders the analytics heading, filter and every section for the range', async () => {
    await setup('analytics', MOCK_DATE_RANGE);

    const analytics = screen.getByRole('region', { name: 'analytics' });
    expect(mockLoadFilters).toHaveBeenCalled();
    expect(
      within(analytics).getByRole('heading', { name: 'Analytics' }),
    ).toBeInTheDocument();
    expect(within(analytics).getByText('DashboardFilters')).toBeInTheDocument();
    for (const name of [
      'PeriodSummary',
      'AttendanceTrend',
      'MatchesRate',
      'PlayerAttendanceRanking',
      'AbsenceReasonsBreakdown',
    ]) {
      expect(within(analytics).getByText(name)).toBeInTheDocument();
    }
    expect(propsSpy.periodSummary).toEqual({ range: MOCK_DATE_RANGE });
    expect(propsSpy.matchesRate).toEqual({ range: MOCK_DATE_RANGE });
    expect(propsSpy.attendanceTrend).toEqual({ range: MOCK_DATE_RANGE });
    expect(propsSpy.ranking).toEqual({ range: MOCK_DATE_RANGE });
    expect(propsSpy.absence).toEqual({ range: MOCK_DATE_RANGE });
  });
});
