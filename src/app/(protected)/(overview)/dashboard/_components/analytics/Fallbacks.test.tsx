import { renderWithUI, screen } from '@/test/utilities';

import {
  AbsenceReasonsFallback,
  AnalyticsFallback,
  AttendanceTrendFallback,
  DateFilterFallback,
  MatchesRateFallback,
  PeriodSummaryFallback,
  RankingFallback,
} from './Fallbacks';

describe('analytics fallbacks', () => {
  test('AttendanceTrendFallback keeps the card header', () => {
    renderWithUI(<AttendanceTrendFallback />);

    expect(screen.getByText('Attendance and Absences')).toBeInTheDocument();
  });

  test.each([
    PeriodSummaryFallback,
    MatchesRateFallback,
    AttendanceTrendFallback,
    RankingFallback,
    AbsenceReasonsFallback,
  ])('$name renders', (Fallback) => {
    const { container } = renderWithUI(<Fallback />);

    expect(container.firstChild).toBeInTheDocument();
  });

  test('DateFilterFallback shows the default window', () => {
    renderWithUI(<DateFilterFallback />);

    expect(
      screen.getByRole('button', { name: /this year/i }),
    ).toBeInTheDocument();
  });

  test('AnalyticsFallback renders the filter and the sections', () => {
    renderWithUI(<AnalyticsFallback />);

    expect(
      screen.getByRole('button', { name: /this year/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Attendance and Absences')).toBeInTheDocument();
  });
});
