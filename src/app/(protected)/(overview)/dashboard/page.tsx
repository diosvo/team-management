import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { loadDashboardFilters } from '@/lib/nuqs';

import type { DateRange } from '@/types/common';

import AnalyticsLayout from './_components/analytics/AnalyticsLayout';
import {
  AbsenceReasonsBreakdownSection,
  AttendanceTrendSection,
  MatchesRateSection,
  PeriodSummarySection,
  PlayerAttendanceRankingSection,
} from './_components/analytics/AnalyticsSections';
import DashboardFilters from './_components/analytics/DashboardFilters';
import {
  AbsenceReasonsFallback,
  AttendanceTrendFallback,
  MatchesRateFallback,
  PeriodSummaryFallback,
  RankingFallback,
} from './_components/analytics/Fallbacks';
import DashboardTabs from './_components/DashboardTabs';
import {
  ComingUpFallback,
  NextMatchFallback,
  TeamSummaryFallback,
} from './_components/overview/Fallbacks';
import OverviewLayout from './_components/overview/OverviewLayout';
import {
  ComingUpSection,
  NextMatchSection,
  TeamSummarySection,
} from './_components/overview/OverviewSections';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('dashboard.metadata');
  return { title: t('title'), description: t('description') };
}

function Overview() {
  return (
    <OverviewLayout
      nextMatch={
        <Suspense fallback={<NextMatchFallback />}>
          <NextMatchSection />
        </Suspense>
      }
      teamSummary={
        <Suspense fallback={<TeamSummaryFallback />}>
          <TeamSummarySection />
        </Suspense>
      }
      comingUp={
        <Suspense fallback={<ComingUpFallback />}>
          <ComingUpSection />
        </Suspense>
      }
    />
  );
}

function Analytics({ range }: { range: DateRange }) {
  return (
    <AnalyticsLayout
      gridId="reports-dashboard"
      filter={<DashboardFilters />}
      summary={
        <Suspense fallback={<PeriodSummaryFallback />}>
          <PeriodSummarySection range={range} />
        </Suspense>
      }
      matches={
        <Suspense fallback={<MatchesRateFallback />}>
          <MatchesRateSection range={range} />
        </Suspense>
      }
      trend={
        <Suspense fallback={<AttendanceTrendFallback />}>
          <AttendanceTrendSection range={range} />
        </Suspense>
      }
      ranking={
        <Suspense fallback={<RankingFallback />}>
          <PlayerAttendanceRankingSection range={range} />
        </Suspense>
      }
      reasons={
        <Suspense fallback={<AbsenceReasonsFallback />}>
          <AbsenceReasonsBreakdownSection range={range} />
        </Suspense>
      }
    />
  );
}

export default async function DashboardsPage(props: PageProps<'/dashboard'>) {
  const { from, to } = await loadDashboardFilters(props.searchParams);

  return (
    <DashboardTabs
      overview={<Overview />}
      analytics={<Analytics range={{ from, to }} />}
    />
  );
}
