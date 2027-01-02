import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Grid, GridItem, HStack, Stack } from '@chakra-ui/react';

import PageTitle from '@/components/PageTitle';

import { DASHBOARD_GRID } from '../grid';

type AnalyticsLayoutProps = Record<
  'filter' | 'summary' | 'matches' | 'trend' | 'ranking' | 'reasons',
  ReactNode
> & { gridId?: string };

/**
 * Places the analytics cards; shared by the page and its fallback.
 * - On desktop, the trend chart spans two rows on the right.
 */
export default function AnalyticsLayout({
  gridId,
  filter,
  summary,
  matches,
  trend,
  ranking,
  reasons,
}: AnalyticsLayoutProps) {
  const t = useTranslations('dashboard.tabs');

  return (
    <Stack gap={6}>
      <HStack justifyContent="flex-end">
        <PageTitle title={t('analytics')} hideBelow="lg" marginEnd="auto" />
        {filter}
      </HStack>
      <Grid id={gridId} {...DASHBOARD_GRID}>
        <GridItem colSpan={{ lg: 4 }}>{summary}</GridItem>
        <GridItem colSpan={{ lg: 4 }} colStart={{ lg: 1 }} rowStart={{ lg: 2 }}>
          {matches}
        </GridItem>
        <GridItem
          colSpan={{ md: 2, lg: 8 }}
          colStart={{ lg: 5 }}
          rowStart={{ lg: 1 }}
          rowSpan={{ lg: 2 }}
        >
          {trend}
        </GridItem>
        <GridItem colSpan={{ lg: 4 }}>{ranking}</GridItem>
        <GridItem colSpan={{ lg: 4 }}>{reasons}</GridItem>
      </Grid>
    </Stack>
  );
}
