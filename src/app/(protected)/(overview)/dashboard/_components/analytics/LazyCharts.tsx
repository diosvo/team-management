'use client';

import dynamic from 'next/dynamic';

import { AttendanceTrendFallback } from './Fallbacks';

/** Loads the chart client-only, keeping Recharts out of the first load. */
const loading = () => <AttendanceTrendFallback />;

export const AttendanceTrend = dynamic(() => import('./AttendanceTrend'), {
  ssr: false,
  loading,
});
