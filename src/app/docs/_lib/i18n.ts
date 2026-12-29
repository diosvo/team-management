import { defineI18n } from 'fumadocs-core/i18n';

import { docsRoute } from './shared';

export const i18n = defineI18n({
  defaultLanguage: 'en',
  languages: ['en', 'vi'],
  // English is unprefixed (see `docsRewrites`); `/docs/vi/...` is Vietnamese
  hideLocale: 'default-locale',
});

export type Language = (typeof i18n.languages)[number];

export function isLanguage(value: unknown): value is Language {
  return (
    typeof value === 'string' &&
    (i18n.languages as Array<string>).includes(value)
  );
}

/**
 * Rewrites unprefixed docs URLs to `/docs/en`.
 * - Used by `next.config.ts`, not `src/proxy.ts` (HTTPS rewrite issue).
 * - Example: `/docs/roster` → `/docs/en/roster`
 */
export const docsRewrites = [
  {
    source: docsRoute,
    destination: `${docsRoute}/${i18n.defaultLanguage}`,
  },
  {
    source: `${docsRoute}/:path((?!(?:${i18n.languages.join('|')})(?:/|$)).+)`,
    destination: `${docsRoute}/${i18n.defaultLanguage}/:path`,
  },
];

/** Public docs URL; English unprefixed, others right after `/docs`. */
export function docsUrl(slugs: Array<string>, lang?: string) {
  const localeSegment = lang && lang !== i18n.defaultLanguage ? lang : null;

  return (
    '/' +
    [...docsRoute.split('/'), localeSegment, ...slugs]
      .filter((segment): segment is string => !!segment)
      .join('/')
  );
}

/** Splits a `/docs/...` path into language and slugs; `null` outside docs. */
export function parseDocsPath(pathname: string) {
  if (pathname !== docsRoute && !pathname.startsWith(`${docsRoute}/`)) {
    return null;
  }

  const slugs = pathname.slice(docsRoute.length).split('/').filter(Boolean);
  const [first, ...rest] = slugs;

  if (isLanguage(first)) {
    return { lang: first, slugs: rest, explicit: true as const };
  }

  return { lang: i18n.defaultLanguage, slugs, explicit: false as const };
}

/** Rewrites a docs pathname to the same page in another language. */
export function switchDocsLanguage(pathname: string, lang: string) {
  const parsed = parseDocsPath(pathname);
  if (!parsed) return docsUrl([], lang);

  return docsUrl(parsed.slugs, lang);
}
