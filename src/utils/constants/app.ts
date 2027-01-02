import type { Option } from '@/types/common';

export const TEAM_ID = 'saigon.rovers';
export const FOUNDING_YEAR = 2024;
export const ESTABLISHED_DATE = FOUNDING_YEAR + '-02-20';
export const DEFAULT_DOB = '2000-01-01';
// ISO 8601 date portion (`yyyy-MM-dd`) of the current instant.
export const CURRENT_DATE = new Date().toISOString().slice(0, 10);

export const DEFAULT_DAY_FORMAT = 'EEEE';
export const SHORT_DAY_FORMAT = 'EEE';
export const DAY_OF_MONTH_FORMAT = 'd';
export const SHORT_MONTH_FORMAT = 'MMM';
export const MONTH_DAY_FORMAT = 'MMM d';
export const LONG_DATE_FORMAT = 'EEEE, MMMM d';
export const DEFAULT_DATE_FORMAT = 'yyyy-MM-dd';
export const LOCALE_DATE_FORMAT = 'dd/MM/yyyy';
/** Keep in step with `LOCALE_DATE_FORMAT`: the picker uses the locale's separator. */
export const LOCALE = 'en-GB';
export const DEFAULT_TIME_FORMAT = 'hh:mm a';
export const LOCALE_TIME_FORMAT = 'HH:mm:ss';
export const LOCALE_DATETIME_FORMAT =
  LOCALE_DATE_FORMAT + ' ' + LOCALE_TIME_FORMAT;

/** `Wednesday, Dec 30, 08:00 AM` */
export const EVENT_DATETIME_FORMAT = `${DEFAULT_DAY_FORMAT}, ${MONTH_DAY_FORMAT}, ${DEFAULT_TIME_FORMAT}`;

export const COOKIE = {
  prefix: 'sgr',
  expires: 60 * 60, // 1 hour in seconds
  maxAge: 60 * 60,
  // Encrypted cookie cache: the proxy must decode with the same strategy
  strategy: 'jwe' as const,
};

/** Cache keys used with `useSWR` */
export const CACHE_KEY = {
  LEAGUES: 'leagues',
  LOCATIONS: 'locations',
  OPPONENTS: 'opponents',
  PLAYERS: 'players',
  PLAYERS_IN_LEAGUE: (league_id: string) => `players-in-league-${league_id}`,
} as const;

/**
 * Cache tags for `'use cache'` + `cacheTag()` in `db/`.
 * @link https://nextjs.org/docs/app/api-reference/directives/use-cache
 */
export const CACHE_TAG = {
  ASSETS: 'assets',
  LEAGUES: 'leagues',
  LOCATIONS: 'locations',
  RULE: 'team-rule',
} as const;

export const ALL: Option<string> = {
  label: 'All',
  value: 'all',
};
