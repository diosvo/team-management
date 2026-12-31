import type { ReactElement, ReactNode } from 'react';

import type { PerformanceTab } from '@/utils/constants';

import { MOCK_PERFORMANCE_RANGE } from '@/test/mocks/performance';
import { renderWithUI, screen, setupTestLifecycle } from '@/test/utilities';

import ProfilePerformance from './ProfilePerformance';

vi.mock('../../performance/_components/PerformanceFilters', () => ({
  default: () => <div>PerformanceFilters</div>,
}));
vi.mock('../../performance/_components/PerformanceSkeleton', () => ({
  SECTION_SKELETONS: {
    attendance: () => <div>AttendanceSkeleton</div>,
    testing: () => <div>TestingSkeleton</div>,
    activity: () => <div>ActivitySkeleton</div>,
    matches: () => <div>MatchesSkeleton</div>,
  },
  StatsSkeleton: () => <div>StatsSkeleton</div>,
}));
vi.mock('../../performance/_components/PerformanceStats', () => ({
  default: ({ target_id }: { target_id: string }) => (
    <div>PerformanceStats {target_id}</div>
  ),
}));
vi.mock('../../performance/_components/PerformanceTabs', () => ({
  default: ({ active, children }: { active: string; children: ReactNode }) => (
    <section aria-label={active}>{children}</section>
  ),
}));
vi.mock('../../performance/_components/Sections', () => ({
  ActivitySection: ({ target_id }: { target_id: string }) => (
    <div>ActivitySection {target_id}</div>
  ),
  AttendanceSection: ({ subject }: { subject: string }) => (
    <div>AttendanceSection {subject}</div>
  ),
  MatchesSection: ({ target_id }: { target_id: string }) => (
    <div>MatchesSection {target_id}</div>
  ),
  TestingSection: ({ subject }: { subject: string }) => (
    <div>TestingSection {subject}</div>
  ),
}));

type Element = ReactElement<
  Partial<{ children: ReactNode; fallback: ReactNode }>
>;

describe('ProfilePerformance', () => {
  setupTestLifecycle();

  const setup = async (tab: PerformanceTab = 'attendance') => {
    const stack = (await ProfilePerformance({
      target_id: 'player-1',
      range: MOCK_PERFORMANCE_RANGE,
      tab,
      subject: 'You',
    })) as Element;
    const [filters, stats, tabs] = stack.props.children as [
      Element,
      Element,
      Element,
    ];
    const section = tabs.props.children as Element;

    return { filters, stats, tabs, section };
  };

  test('puts the period picker above the open tab', async () => {
    const { filters, tabs } = await setup('testing');
    renderWithUI(filters);

    expect(screen.getByText('PerformanceFilters')).toBeInTheDocument();
    expect(tabs.props).toMatchObject({ active: 'testing' });
  });

  test('streams the stats behind their skeleton', async () => {
    const { stats } = await setup();
    renderWithUI(<>{stats.props.fallback}</>);

    expect(screen.getByText('StatsSkeleton')).toBeInTheDocument();
  });

  test.each([
    ['attendance', 'AttendanceSection You', 'AttendanceSkeleton'],
    ['testing', 'TestingSection You', 'TestingSkeleton'],
    ['activity', 'ActivitySection player-1', 'ActivitySkeleton'],
    ['matches', 'MatchesSection player-1', 'MatchesSkeleton'],
  ] as const)(
    'renders only the %s section, with its skeleton',
    async (tab, content, skeleton) => {
      const { section } = await setup(tab);
      renderWithUI(
        <>
          {section.props.children}
          {section.props.fallback}
        </>,
      );

      expect(screen.getByText(content)).toBeInTheDocument();
      expect(screen.getByText(skeleton)).toBeInTheDocument();
    },
  );
});
