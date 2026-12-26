import { parseAsArrayOf, parseAsStringLiteral, useQueryStates } from 'nuqs';

import { commonParams, getDefaults } from '@/lib/nuqs';

import type { FilterDef } from '@/types/filters';

import { LEVELS, SITE_KEYS, SITES } from './format';
import { DEFAULT_LEVELS } from './search';

const params = {
  ...commonParams,
  level: parseAsArrayOf(
    parseAsStringLiteral(['high', 'medium', 'low'] as const),
  ).withDefault(DEFAULT_LEVELS),
  site: parseAsArrayOf(parseAsStringLiteral(SITE_KEYS)).withDefault([]),
  show: parseAsArrayOf(
    parseAsStringLiteral(['recent', 'banned', 'unbanned', 'posts'] as const),
  ).withDefault([]),
};

/** Search, filters and page, kept in the URL. */
export const useSuspectFilters = () => useQueryStates(params);
export const FILTER_DEFAULTS = getDefaults(params);

const toFilter = (
  key: string,
  label: string,
  options: Record<string, { label: string }>,
): FilterDef => ({
  key,
  label,
  control: {
    type: 'checkbox-group',
    options: Object.entries(options).map(([value, { label }]) => ({
      value,
      label,
    })),
  },
});

export const FILTERS = [
  toFilter('level', 'Risk', LEVELS),
  toFilter('site', 'Site', SITES),
  toFilter('show', 'Show only', {
    recent: { label: 'Last 24 hours' },
    banned: { label: 'Banned' },
    unbanned: { label: 'Not banned' },
    posts: { label: 'Rejected POSTs' },
  }),
];
