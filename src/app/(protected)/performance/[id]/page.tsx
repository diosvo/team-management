import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('performance.metadata');
  return { title: t('title'), description: t('description') };
}

/** Redirects old links to the profile's Performance tab, keeping the query. */
export default async function PerformancePage({
  params,
  searchParams,
}: PageProps<'/performance/[id]'>) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const search = new URLSearchParams({ section: 'performance' });

  for (const [key, value] of Object.entries(query)) {
    for (const item of [value].flat()) {
      if (typeof item === 'string' && key !== 'section') {
        search.append(key, item);
      }
    }
  }

  return permanentRedirect(`/profile/${id}?${search}`);
}
