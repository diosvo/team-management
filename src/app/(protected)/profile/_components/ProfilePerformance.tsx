import { type ReactNode, Suspense } from 'react';
import { Box, Flex, Stack } from '@chakra-ui/react';

import type { PerformanceTab } from '@/utils/constants';

import type { DateRange } from '@/types/common';

import PerformanceFilters from '../../performance/_components/PerformanceFilters';
import {
  SECTION_SKELETONS,
  StatsSkeleton,
} from '../../performance/_components/PerformanceSkeleton';
import PerformanceStats from '../../performance/_components/PerformanceStats';
import PerformanceTabs from '../../performance/_components/PerformanceTabs';
import {
  ActivitySection,
  AttendanceSection,
  MatchesSection,
  TestingSection,
} from '../../performance/_components/Sections';

type ProfilePerformanceProps = {
  target_id: string;
  range: DateRange;
  tab: PerformanceTab;
  /** Who the charts compare: "You" on your own profile, else the name. */
  subject: string;
};

export default async function ProfilePerformance({
  target_id,
  range,
  tab,
  subject,
}: ProfilePerformanceProps) {
  const SectionSkeleton = SECTION_SKELETONS[tab];
  const sections: Record<PerformanceTab, () => ReactNode> = {
    attendance: () => (
      <AttendanceSection
        target_id={target_id}
        range={range}
        subject={subject}
      />
    ),
    testing: () => <TestingSection target_id={target_id} subject={subject} />,
    activity: () => <ActivitySection target_id={target_id} range={range} />,
    matches: () => <MatchesSection target_id={target_id} range={range} />,
  };

  return (
    <Stack gap={6}>
      <Flex justifyContent="flex-end">
        <Box width={{ base: 'full', md: 'auto' }}>
          <PerformanceFilters />
        </Box>
      </Flex>

      <Suspense fallback={<StatsSkeleton />}>
        <PerformanceStats target_id={target_id} range={range} />
      </Suspense>

      <PerformanceTabs active={tab}>
        <Suspense key={tab} fallback={<SectionSkeleton />}>
          {sections[tab]()}
        </Suspense>
      </PerformanceTabs>
    </Stack>
  );
}
