import { AttendanceStatus } from '@/utils/enum';

import { MOCK_ATTENDANCE_STATS } from '@/test/mocks/attendance';
import {
  axeInteractiveStat,
  expectNoA11yViolations,
  mockUseQueryStates,
  renderWithUI,
  screen,
  setupTestLifecycle,
} from '@/test/utilities';
import type { AttendanceStats as StatsType } from '@/types/attendance';

import AttendanceStats from './AttendanceStats';

describe('AttendanceStats', () => {
  const setSearchParams = vi.fn();

  const setup = (stats: StatsType = MOCK_ATTENDANCE_STATS) => {
    mockUseQueryStates({}, setSearchParams);

    return renderWithUI(<AttendanceStats stats={stats} />);
  };

  setupTestLifecycle();

  test('should be accessible', async () => {
    const { container } = setup();

    await expectNoA11yViolations(container, axeInteractiveStat);
  });

  test('renders all stat cards with their labels', () => {
    setup();

    expect(screen.getByText('Absent')).toBeInTheDocument();
    expect(screen.getByText('Present Rate')).toBeInTheDocument();
  });

  test('renders the stat values', () => {
    setup();

    expect(
      screen.getByText(String(MOCK_ATTENDANCE_STATS.absent_count)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(String(MOCK_ATTENDANCE_STATS.present_rate)),
    ).toBeInTheDocument();
    expect(screen.getByText('%')).toBeInTheDocument();
  });

  test('filters by Absent when its card is clicked', async () => {
    const { user } = setup();

    await user.click(screen.getByText('Absent'));

    expect(setSearchParams).toHaveBeenCalledWith({
      page: 1,
      q: '',
      status: [AttendanceStatus.ABSENT],
    });
  });

  test('present rate card is not clickable', async () => {
    const { user } = setup();

    await user.click(screen.getByText('Present Rate'));

    expect(setSearchParams).not.toHaveBeenCalled();
  });

  test('does not filter when a stat card with a count of 0 is clicked', async () => {
    const { user } = setup({
      ...MOCK_ATTENDANCE_STATS,
      absent_count: 0,
    });

    await user.click(screen.getByText('Absent'));

    expect(setSearchParams).not.toHaveBeenCalled();
  });
});
