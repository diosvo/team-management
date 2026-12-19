'use client';

import dynamic from 'next/dynamic';

import { ChartSkeleton } from './PerformanceSkeleton';

/** Lazy-loaded charts, with skeletons against layout jumps. */
const loading = () => <ChartSkeleton />;

export const AttendanceTrendChart = dynamic(
  () => import('./attendance/AttendanceTrendChart'),
  { ssr: false, loading },
);

export const TestProgressChart = dynamic(
  () => import('./testing/TestProgressChart'),
  {
    ssr: false,
    loading,
  },
);

export const TestRadarChart = dynamic(
  () => import('./testing/TestRadarChart'),
  {
    ssr: false,
    loading,
  },
);

export const MatchStatsChart = dynamic(
  () => import('./matches/MatchStatsChart'),
  {
    ssr: false,
    loading,
  },
);
