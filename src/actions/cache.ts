import { revalidatePath } from 'next/cache';

/**
 * @link https://nextjs.org/docs/app/api-reference/functions/revalidatePath
 */
export const revalidate = {
  // Cached entities (use cache tag + revalidatePath)
  leagues: () => {
    revalidatePath('/leagues');
    // revalidateTag(CACHE_TAG.LEAGUES, 'max');  // temp turn-off
  },
  locations: () => {
    revalidatePath('/locations');
    // revalidateTag(CACHE_TAG.LOCATIONS, 'max');
  },
  rule: () => {
    revalidatePath('/team-rule');
    // revalidateTag(CACHE_TAG.RULE, 'max');
  },
  // Non-cached entities (revalidatePath only)
  accounts: () => revalidatePath('/accounts'),
  achievements: () => revalidatePath('/achievements'),
  assets: () => revalidatePath('/assets'),
  attendances: () => revalidatePath('/attendance'),
  documents: () => revalidatePath('/documents'),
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
  teams: () => revalidatePath('/teams'),
  // Layout scope so the progression pages, built from the same results, refresh too.
  testResults: () => revalidatePath('/periodic-testing', 'layout'),
  testTypes: () => revalidatePath('/periodic-testing', 'layout'),
  testNotes: (playerId: string) =>
    revalidatePath(`/periodic-testing/progression/${playerId}`),
  user: (userId: string) => revalidatePath(`/profile/${userId}`),
} as const;
