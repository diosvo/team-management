import { AnalyticsFallback } from './_components/analytics/Fallbacks';
import DashboardTabs from './_components/DashboardTabs';
import { OverviewFallback } from './_components/overview/Fallbacks';

export default function DashboardLoading() {
  return (
    <DashboardTabs
      overview={<OverviewFallback />}
      analytics={<AnalyticsFallback />}
    />
  );
}
