import { useMemo } from 'react';

import { buildPredicate } from '@/utils/filters';

import type { TrainingSessionWithDetails } from '@/types/training-session';

/** Matches sessions on their venue; shared by the list and the calendar. */
export default function useSessionSearch(query: string) {
  return useMemo(
    () =>
      buildPredicate<TrainingSessionWithDetails>({
        search: { query, fields: [({ location }) => location?.name] },
      }),
    [query],
  );
}
