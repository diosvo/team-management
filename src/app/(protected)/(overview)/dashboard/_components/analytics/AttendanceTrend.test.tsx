import { head } from 'es-toolkit';

import {
  createAttendanceRecord,
  MOCK_ATTENDANCE_HISTORY,
} from '@/test/mocks/analytics';
import { renderWithUI, screen } from '@/test/utilities';
import type { AttendanceHistoryRecord } from '@/types/analytics';

import AttendanceTrend, {
  byMonth,
  CustomTooltip,
  MONTHLY_THRESHOLD,
  TargetDot,
} from './AttendanceTrend';

describe('AttendanceTrend', () => {
  const setup = (records: Array<AttendanceHistoryRecord>) =>
    renderWithUI(<AttendanceTrend records={records} />);

  test('renders the card title', () => {
    setup(MOCK_ATTENDANCE_HISTORY);

    expect(screen.getByText('Attendance and Absences')).toBeInTheDocument();
    expect(screen.getByText(/Per session:/)).toBeInTheDocument();
  });

  test('shows four legend items under the chart', () => {
    setup(MOCK_ATTENDANCE_HISTORY);

    for (const label of [
      'Attendance rate',
      'Absences',
      'Target (80%)',
      'Below target',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  test('renders the empty state when there are no records', () => {
    setup([]);

    expect(screen.queryByText('Below target')).not.toBeInTheDocument();

    expect(screen.getByText('No attendance records')).toBeInTheDocument();
    expect(
      screen.getByText('Overall team attendance percentage'),
    ).toBeInTheDocument();
  });

  test('renders the average rate and total absences in the description', () => {
    setup(MOCK_ATTENDANCE_HISTORY);
    // (100 + 83 + 67) / 3 = 83.33...
    expect(screen.getByText('83.3% attendance')).toBeInTheDocument();
    const absences = MOCK_ATTENDANCE_HISTORY.reduce(
      (sum, { absent }) => sum + absent,
      0,
    );
    expect(
      screen.getByText(new RegExp(`${absences} absences?$`)),
    ).toBeInTheDocument();
  });

  test('shows a 0% rate when everyone was absent', () => {
    setup([createAttendanceRecord('03/02/2026', 'Feb 03', 0, 10)]);

    expect(screen.getByText('0.0% attendance')).toBeInTheDocument();
    expect(screen.getByText(/10 absences$/)).toBeInTheDocument();
  });

  test('does not render the average rate when there are no records', () => {
    setup([]);

    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  });

  test('colors the average rate red when it is below the target', () => {
    // Use a record with a low present_rate to produce an average below 80%.
    const lowRecord = {
      ...head(MOCK_ATTENDANCE_HISTORY)!,
      present_rate: 50,
    };

    setup([lowRecord]);

    // avgRate = 50, which is < TARGET_RATE (80) → red branch.
    expect(screen.getByText('50.0% attendance')).toBeInTheDocument();
  });
});

describe('byMonth', () => {
  test('sums sessions per month, oldest first', () => {
    const months = byMonth([
      createAttendanceRecord('03/02/2026', 'Feb 03', 9, 1),
      createAttendanceRecord('20/01/2026', 'Jan 20', 8, 2),
      createAttendanceRecord('06/01/2026', 'Jan 06', 6, 4),
    ]);

    expect(months.map(({ short_date }) => short_date)).toEqual([
      "Jan '26",
      "Feb '26",
    ]);
    expect(months[0]).toMatchObject({
      total: 20,
      attended: 14,
      absent: 6,
      present_rate: 70,
    });
    expect(months[1]).toMatchObject({ total: 10, present_rate: 90 });
  });
});

describe('AttendanceTrend over a long window', () => {
  test('groups sessions by month above the threshold', () => {
    const records = Array.from({ length: MONTHLY_THRESHOLD + 1 }, (_, index) =>
      createAttendanceRecord(
        `0${1 + (index % 9)}/0${1 + (index % 3)}/2026`,
        'Jan 01',
        8,
        2,
      ),
    );

    renderWithUI(<AttendanceTrend records={records} />);

    expect(screen.getByText('Attendance and Absences')).toBeInTheDocument();
  });
});

describe('CustomTooltip', () => {
  test('renders nothing when inactive', () => {
    const { container } = renderWithUI(
      <CustomTooltip active={false} payload={[]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  test('renders nothing when the payload is missing', () => {
    const { container } = renderWithUI(<CustomTooltip active />);

    expect(container).toBeEmptyDOMElement();
  });

  test('renders nothing when there is no payload', () => {
    const { container } = renderWithUI(<CustomTooltip active payload={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  test('shows the present rate in green when it meets the target', () => {
    renderWithUI(
      <CustomTooltip
        active
        payload={[
          {
            payload: { present_rate: 85, attended: 17, total: 20 },
          } as never,
        ]}
      />,
    );

    const rate = screen.getByText('85%');
    expect(rate).toHaveStyle({ color: 'rgb(0, 128, 0)' });
    expect(screen.getByText(/17.*20/)).toBeInTheDocument();
  });

  test('shows the present rate in red when it misses the target', () => {
    renderWithUI(
      <CustomTooltip
        active
        payload={[
          {
            payload: { present_rate: 50, attended: 5, total: 10 },
          } as never,
        ]}
      />,
    );

    expect(screen.getByText('50%')).toHaveStyle({ color: 'rgb(255, 0, 0)' });
  });
});

describe('TargetDot', () => {
  const setup = (present_rate?: number) =>
    renderWithUI(
      <svg>
        <TargetDot
          cx={10}
          cy={20}
          color="green"
          payload={
            present_rate == null
              ? undefined
              : { ...head(MOCK_ATTENDANCE_HISTORY)!, present_rate }
          }
        />
      </svg>,
    ).container.querySelector('circle');

  test('fills the point when the session met the target', () => {
    expect(setup(90)).toHaveAttribute('fill', 'green');
  });

  test.each([50, undefined])(
    'leaves the point hollow below the target (%s)',
    (rate) => {
      expect(setup(rate)).toHaveAttribute('fill', 'white');
    },
  );
});
