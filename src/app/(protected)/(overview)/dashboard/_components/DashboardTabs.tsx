'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Box, Stack, Tabs } from '@chakra-ui/react';

import { DASHBOARD_TABS, type DashboardTab } from '@/utils/constants';

import { useDashboardFilters } from '@/lib/nuqs';

const sectionId = (value: string) => `dashboard-${value}`;
const tabId = (value: string) => `dashboard-tab-${value}`;

type DashboardTabsProps = Record<DashboardTab, ReactNode>;

/** Renders both sections; below `lg`, tabs toggle which one is visible. */
export default function DashboardTabs(sections: DashboardTabsProps) {
  const t = useTranslations('dashboard.tabs');
  const [{ tab }, setSearchParams] = useDashboardFilters();

  return (
    <Stack gap={6}>
      <Tabs.Root
        value={tab}
        variant="line"
        size={{ base: 'sm', md: 'md' }}
        hideFrom="lg"
        ids={{ content: sectionId, trigger: tabId }}
        onValueChange={({ value }) =>
          setSearchParams({ tab: value as DashboardTab }, { shallow: true })
        }
      >
        <Tabs.List>
          {DASHBOARD_TABS.map((value) => (
            <Tabs.Trigger key={value} value={value}>
              {t(value)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs.Root>

      {DASHBOARD_TABS.map((value) => (
        <Box
          key={value}
          id={sectionId(value)}
          role="tabpanel"
          aria-labelledby={tabId(value)}
          data-section={value}
          display={{ base: value === tab ? 'block' : 'none', lg: 'block' }}
        >
          {sections[value]}
        </Box>
      ))}
    </Stack>
  );
}
