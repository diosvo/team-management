'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Tabs } from '@chakra-ui/react';

import {
  PERFORMANCE_TAB_SELECTION,
  type PerformanceTab,
} from '@/utils/constants';

import { usePerformanceFilters } from '@/lib/nuqs';

import { SECTION_SKELETONS } from './PerformanceSkeleton';

type PerformanceTabsProps = Partial<{
  /** The tab the server rendered `children` for. */
  active: PerformanceTab;
  children: ReactNode;
}>;

/**
 * Tab bar over the server-rendered section.
 * - A tab click navigates, so only that tab fetches.
 * - Without `children`: the loading state.
 */
export default function PerformanceTabs({
  active,
  children,
}: PerformanceTabsProps) {
  const t = useTranslations('performance.tabs');
  const [{ tab }, setSearchParams] = usePerformanceFilters();
  const SectionSkeleton = SECTION_SKELETONS[tab];

  return (
    <Tabs.Root
      value={tab}
      variant="subtle"
      size="sm"
      onValueChange={({ value }) =>
        setSearchParams(
          { tab: value as PerformanceTab, page: 1 },
          { shallow: false },
        )
      }
    >
      <Tabs.List gap={1} overflowX="auto">
        {PERFORMANCE_TAB_SELECTION.map(({ value }) => (
          <Tabs.Trigger
            key={value}
            value={value}
            height={8}
            borderRadius="md"
            borderWidth="1px"
            borderColor="transparent"
            _selected={{
              bg: 'primary',
              color: 'white',
              borderColor: 'primary',
            }}
          >
            {t(value)}
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      <Tabs.Content value={tab}>
        {tab === active && children ? children : <SectionSkeleton />}
      </Tabs.Content>
    </Tabs.Root>
  );
}
