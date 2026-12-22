import { revalidatePath, updateTag } from 'next/cache';

import { CACHE_TAG } from '@/utils/constants';

/**
 * - `updateTag` drops cached data at once; `revalidateTag` would serve it once more.
 * @link https://nextjs.org/docs/app/api-reference/functions/updateTag
 * @link https://nextjs.org/docs/app/api-reference/functions/revalidatePath
 */
export const revalidate = {
  // Cached entities (updateTag + revalidatePath)
  locations: () => {
    updateTag(CACHE_TAG.LOCATIONS);
    revalidatePath('/locations');
  },
  rule: () => {
    updateTag(CACHE_TAG.RULE);
    revalidatePath('/team-rule');
  },
  teams: () => {
    updateTag(CACHE_TAG.OPPONENTS);
    revalidatePath('/teams');
  },
  // Non-cached entities (revalidatePath only)
  accounts: () => revalidatePath('/accounts'),
  achievements: () => revalidatePath('/achievements'),
  assets: () => revalidatePath('/assets'),
  attendances: () => revalidatePath('/attendance'),
  documents: () => revalidatePath('/documents'),
  // Not cached: status follows today's date, counts follow rosters and medals
  leagues: () => revalidatePath('/leagues'),
  matches: () => revalidatePath('/matches'),
  reports: () => revalidatePath('/reports'),
  matchStats: () => {
    revalidatePath('/matches');
    revalidatePath('/matches/stats');
    revalidatePath('/performance/[id]', 'page');
  },
  roster: () => revalidatePath('/roster'),
  sessions: () => revalidatePath('/training'),
  templates: () => revalidatePath('/training/templates'),
  // Layout scope so the progression pages, built from the same results, refresh too.
  testResults: () => revalidatePath('/periodic-testing', 'layout'),
  testTypes: () => revalidatePath('/periodic-testing', 'layout'),
  testNotes: (playerId: string) =>
    revalidatePath(`/periodic-testing/progression/${playerId}`),
  user: (userId: string) => revalidatePath(`/profile/${userId}`),
} as const;
