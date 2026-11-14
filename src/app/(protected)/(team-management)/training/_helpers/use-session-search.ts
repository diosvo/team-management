import { useCallback } from 'react';

import type { TrainingSessionWithDetails } from '@/types/training-session';

/** Matches sessions on their venue; shared by the list and the calendar. */
export default function useSessionSearch(query: string) {
  return useCallback(
    (session: TrainingSessionWithDetails) =>
      (session.location?.name ?? '')
        .toLowerCase()
        .includes(query.toLowerCase()),
    [query],
  );
}
