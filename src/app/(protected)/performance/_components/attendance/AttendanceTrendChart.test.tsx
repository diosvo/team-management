import type { ComponentProps } from 'react';

import { renderWithUI, screen } from '@/test/utilities';
import type { MonthlyAttendance } from '@/types/performance';

import AttendanceTrendChart from './AttendanceTrendChart';

// Fixed size: jsdom gives a responsive chart none
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  return {
    ...actual,
    LineChart: (props: ComponentProps<typeof actual.LineChart>) => (
      <actual.LineChart
        {...props}
        responsive={false}
        width={600}
        height={300}
      />
    ),
  };
});

const RECORDS: Array<MonthlyAttendance> = [
  { month: '2026-01', player: 80, team: 75 },
  { month: '2026-02', player: null, team: 70 },
];

describe('AttendanceTrendChart', () => {
  test('renders the trend chart in English', () => {
    const { container } = renderWithUI(
      <AttendanceTrendChart records={RECORDS} subject="You" />,
    );

    expect(container.firstChild).toBeInTheDocument();
  });

  test('renders the trend chart in Vietnamese', () => {
    const { container } = renderWithUI(
      <AttendanceTrendChart records={RECORDS} subject="Bạn" />,
      { locale: 'vi' },
    );

    expect(container.firstChild).toBeInTheDocument();
  });

  test('labels the Y axis as percentages', () => {
    renderWithUI(<AttendanceTrendChart records={RECORDS} subject="You" />);

    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  test('names the player, the team and the target in the legend', () => {
    renderWithUI(<AttendanceTrendChart records={RECORDS} subject="You" />);

    for (const label of ['You', 'Team', 'Target 80%']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  test('adds the year to the months of a longer range', () => {
    renderWithUI(
      <AttendanceTrendChart
        records={[{ month: '2025-12', player: 70, team: 75 }, ...RECORDS]}
        subject="You"
      />,
    );

    // recharts keeps a hidden copy to measure the text.
    expect(screen.getAllByText('Dec 25')[0]).toBeInTheDocument();
  });
});
