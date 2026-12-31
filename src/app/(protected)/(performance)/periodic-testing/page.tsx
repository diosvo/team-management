import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { loadPeriodicTestingFilters } from '@/lib/nuqs';

import { getTestDates, getTestResult } from '@/actions/test-result';

import PlayerPerformanceMatrix from './_components/PlayerPerformanceMatrix';
import TestingFilters from './_components/TestingFilters';
import TestingHeader from './_components/TestingHeader';
import TestingStats from './_components/TestingStats';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('periodicTesting.metadata');
  return { title: t('title'), description: t('description') };
}

export default async function PeriodicTestingPage({
  searchParams,
}: PageProps<'/periodic-testing'>) {
  const filters = await loadPeriodicTestingFilters(searchParams);
  const pendingDates = getTestDates();
  // Newest first: without a picked date, show the most recent test day.
  const date = filters.date || ((await pendingDates)[0] ?? '');
  const [result, dates] = await Promise.all([
    getTestResult(date),
    pendingDates,
  ]);

  return (
    <>
      <TestingHeader />
      <TestingStats
        stats={{
          completed_tests: result.headers.length,
          total_players: result.players.length,
        }}
      />
      <TestingFilters dates={dates} date={date} />
      <PlayerPerformanceMatrix result={result} date={date} />
    </>
  );
}
