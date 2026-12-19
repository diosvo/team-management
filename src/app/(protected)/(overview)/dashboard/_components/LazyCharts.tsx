'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@chakra-ui/react';

/**
 * Loads each chart in a client-only chunk, keeping recharts out of first load.
 * - `ssr: false` needs a client module.
 */
const loading = () => <Skeleton height="320px" borderRadius="md" />;

export const MatchesRate = dynamic(() => import('./MatchesRate'), {
  ssr: false,
  loading,
});

export const AttendanceTrend = dynamic(() => import('./AttendanceTrend'), {
  ssr: false,
  loading,
});

export const AbsenceReasonsBreakdown = dynamic(
  () => import('./AbsenceReasonsBreakdown'),
  {
    ssr: false,
    loading,
  },
);
