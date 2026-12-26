import { isBanned, isRecent } from './analysis';
import {
  SITE_KEYS,
  SITES,
  toCountryName,
  toVietnameseCountryName,
} from './format';
import type { Level, Site, SuspectIp } from './types';

export type Show = 'recent' | 'banned' | 'unbanned' | 'posts';

/** An empty list doesn't filter. */
export type Filters = {
  q: string;
  level: Array<Level>;
  site: Array<Site>;
  show: Array<Show>;
};

export const DEFAULT_LEVELS: Array<Level> = ['high', 'medium'];

/** @example 'Việt Nam' → 'viet nam' */
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('đ', 'd');

/** English and Vietnamese names. */
const toCountryNames = (row: SuspectIp) =>
  row.code
    ? [toCountryName(row.code), toVietnameseCountryName(row.code)].map(
        normalize,
      )
    : [];

/** All text of an IP that the search box looks in. */
const toHaystack = (row: SuspectIp) =>
  normalize(
    [
      row.ip,
      ...toCountryNames(row),
      ...SITE_KEYS.filter((site) => row.requests[site]).map(
        (site) => SITES[site].label,
      ),
      ...row.reasons,
      ...row.urls,
      ...row.agents,
    ].join('\n'),
  );

/**
 * Splits a query into whole country names and other words.
 * @example 'Hà Lan .env' → { countries: ['ha lan'], words: ['.env'] }
 */
export const parseQuery = (rows: Array<SuspectIp>, query: string) => {
  const names = [...new Set(rows.flatMap(toCountryNames))].sort(
    (a, b) => b.length - a.length,
  );
  const countries: Array<string> = [];
  let rest = ` ${normalize(query).split(/\s+/).join(' ')} `;
  for (const name of names) {
    if (!rest.includes(` ${name} `)) continue;
    countries.push(name);
    rest = rest.replace(` ${name} `, ' ');
  }
  return { countries, words: rest.split(' ').filter(Boolean) };
};

const SHOW_ONLY: Record<Show, (row: SuspectIp, now: number) => boolean> = {
  recent: isRecent,
  banned: isBanned,
  unbanned: (row, now) => !isBanned(row, now),
  posts: (row) => row.rejectedPosts >= 3,
};

/** IPs that match every word of the query and every filter. */
export const filterIps = (
  rows: Array<SuspectIp>,
  filters: Filters,
  now: number,
) => {
  const { countries, words } = parseQuery(rows, filters.q);
  const { level, site, show } = filters;

  const matchesFilters = (row: SuspectIp) =>
    (!level.length || level.includes(row.level)) &&
    (!site.length || site.some((name) => row.requests[name])) &&
    show.every((name) => SHOW_ONLY[name](row, now));

  const matchesQuery = (row: SuspectIp) => {
    const names = toCountryNames(row);
    const haystack = toHaystack(row);
    return (
      (!countries.length || countries.some((name) => names.includes(name))) &&
      words.every((word) => haystack.includes(word))
    );
  };

  return rows.filter((row) => matchesFilters(row) && matchesQuery(row));
};

/** First requested URL that contains one of the words; `null` if none. */
export const findUrl = (row: SuspectIp, allWords: Array<string>) => {
  const words = allWords.filter((word) => word.length > 1);
  return (
    row.urls.find((url) =>
      words.some((word) => normalize(url).includes(word)),
    ) ?? null
  );
};
