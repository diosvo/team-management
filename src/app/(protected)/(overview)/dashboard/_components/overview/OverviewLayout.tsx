import type { ReactNode } from 'react';
import { Grid, GridItem } from '@chakra-ui/react';

import QuickActions from './QuickActions';

import { DASHBOARD_GRID } from '../grid';

type OverviewLayoutProps = Record<
  'nextMatch' | 'teamSummary' | 'comingUp',
  ReactNode
>;

/** Places the overview cards; shared by the page and its fallback. */
export default function OverviewLayout({
  nextMatch,
  teamSummary,
  comingUp,
}: OverviewLayoutProps) {
  return (
    <Grid {...DASHBOARD_GRID}>
      <GridItem colSpan={{ md: 2, lg: 4 }}>{nextMatch}</GridItem>
      <GridItem colSpan={{ lg: 4 }}>{teamSummary}</GridItem>
      <GridItem colSpan={{ lg: 4 }}>
        <QuickActions />
      </GridItem>
      <GridItem colSpan={{ md: 2, lg: 12 }}>{comingUp}</GridItem>
    </Grid>
  );
}
