import {
  getAttendanceHistory,
  getAttendanceSummary,
  getMatchesRate,
  getMostAbsenceReasons,
  getPeriodSummary,
} from '@/actions/analytics';
import {
  MOCK_ABSENCE_REASONS,
  MOCK_ATTENDANCE_HISTORY,
  MOCK_DATE_RANGE,
  MOCK_MATCHES_RATE,
  MOCK_PERIOD_SUMMARY,
  MOCK_PLAYERS_ATTENDANCE_SUMMARY,
} from '@/test/mocks/analytics';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import {
  AbsenceReasonsBreakdownSection,
  AttendanceTrendSection,
  MatchesRateSection,
  PeriodSummarySection,
  PlayerAttendanceRankingSection,
} from './AnalyticsSections';

vi.mock('@/actions/analytics', () => ({
  getAttendanceHistory: vi.fn(),
  getAttendanceSummary: vi.fn(),
  getMatchesRate: vi.fn(),
  getMostAbsenceReasons: vi.fn(),
  getPeriodSummary: vi.fn(),
}));

// Covered by its own tests; capture the props passed through
const propsSpy = {
  periodSummary: undefined as unknown,
  matchesRate: undefined as unknown,
  attendanceTrend: undefined as unknown,
  ranking: undefined as unknown,
  absence: undefined as unknown,
};

vi.mock('./PeriodSummary', () => ({
  default: (props: unknown) => {
    propsSpy.periodSummary = props;
    return <div>PeriodSummary</div>;
  },
}));

vi.mock('./MatchesRate', () => ({
  default: (props: unknown) => {
    propsSpy.matchesRate = props;
    return <div>MatchesRate</div>;
  },
}));
vi.mock('./LazyCharts', () => ({
  AttendanceTrend: (props: unknown) => {
    propsSpy.attendanceTrend = props;
    return <div>AttendanceTrend</div>;
  },
}));
vi.mock('./AbsenceReasonsBreakdown', () => ({
  default: (props: unknown) => {
    propsSpy.absence = props;
    return <div>AbsenceReasonsBreakdown</div>;
  },
}));
vi.mock('./PlayerAttendanceRanking', () => ({
  default: (props: unknown) => {
    propsSpy.ranking = props;
    return <div>PlayerAttendanceRanking</div>;
  },
}));

describe('AnalyticsSections', () => {
  setupTestLifecycle();

  test('PeriodSummarySection fetches by range and passes the summary', async () => {
    vi.mocked(getPeriodSummary).mockResolvedValue(MOCK_PERIOD_SUMMARY);

    renderWithUI(await PeriodSummarySection({ range: MOCK_DATE_RANGE }));

    expect(getPeriodSummary).toHaveBeenCalledWith(MOCK_DATE_RANGE);
    expect(propsSpy.periodSummary).toEqual({ summary: MOCK_PERIOD_SUMMARY });
  });

  test('MatchesRateSection fetches by range and passes records', async () => {
    vi.mocked(getMatchesRate).mockResolvedValue(MOCK_MATCHES_RATE);

    renderWithUI(await MatchesRateSection({ range: MOCK_DATE_RANGE }));

    expect(getMatchesRate).toHaveBeenCalledWith(MOCK_DATE_RANGE);
    expect(screen.getByText('MatchesRate')).toBeInTheDocument();
    expect(propsSpy.matchesRate).toEqual({ records: MOCK_MATCHES_RATE });
  });

  test('AttendanceTrendSection fetches by range and passes records', async () => {
    vi.mocked(getAttendanceHistory).mockResolvedValue(MOCK_ATTENDANCE_HISTORY);

    renderWithUI(await AttendanceTrendSection({ range: MOCK_DATE_RANGE }));

    expect(getAttendanceHistory).toHaveBeenCalledWith(MOCK_DATE_RANGE);
    expect(propsSpy.attendanceTrend).toEqual({
      records: MOCK_ATTENDANCE_HISTORY,
    });
  });

  test('PlayerAttendanceRankingSection fetches by range and passes records', async () => {
    vi.mocked(getAttendanceSummary).mockResolvedValue(
      MOCK_PLAYERS_ATTENDANCE_SUMMARY,
    );

    renderWithUI(
      await PlayerAttendanceRankingSection({ range: MOCK_DATE_RANGE }),
    );

    expect(getAttendanceSummary).toHaveBeenCalledWith(MOCK_DATE_RANGE);
    expect(propsSpy.ranking).toEqual({
      records: MOCK_PLAYERS_ATTENDANCE_SUMMARY,
    });
  });

  test('AbsenceReasonsBreakdownSection fetches by range and passes reasons', async () => {
    vi.mocked(getMostAbsenceReasons).mockResolvedValue(MOCK_ABSENCE_REASONS);

    renderWithUI(
      await AbsenceReasonsBreakdownSection({ range: MOCK_DATE_RANGE }),
    );

    expect(getMostAbsenceReasons).toHaveBeenCalledWith(MOCK_DATE_RANGE);
    expect(propsSpy.absence).toEqual({ reasons: MOCK_ABSENCE_REASONS });
  });
});
