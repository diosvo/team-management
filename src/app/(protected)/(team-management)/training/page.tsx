import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { parseISO } from 'date-fns';

import { thisWeek } from '@/utils/datetime';

import { loadTrainingFilters } from '@/lib/nuqs';

import { getSessions } from '@/actions/training-session';

import SessionCalendar from './_components/SessionCalendar';
import SessionFilters from './_components/SessionFilters';
import SessionHeader from './_components/SessionHeader';
import SessionStats from './_components/SessionStats';
import SessionTable from './_components/SessionTable';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('training.metadata');
  return { title: t('title'), description: t('description') };
}

export default async function TrainingSessionsPage(
  props: PageProps<'/training'>,
) {
  const params = await loadTrainingFilters(props.searchParams);
  const isCalendar = params.view === 'calendar';
  // The calendar always shows one full week: the one `from` falls in.
  const range = isCalendar ? thisWeek(parseISO(params.from)) : params;
  const { stats, data } = await getSessions({ ...params, ...range });

  return (
    <>
      <SessionHeader />
      <SessionStats stats={stats} />
      <SessionFilters />
      {isCalendar ? (
        <SessionCalendar sessions={data} weekStart={range.from} />
      ) : (
        <SessionTable sessions={data} />
      )}
    </>
  );
}
