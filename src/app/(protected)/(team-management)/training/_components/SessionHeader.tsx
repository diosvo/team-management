'use client';

import { useTranslations } from 'next-intl';
import { ButtonGroup, IconButton } from '@chakra-ui/react';
import { CalendarDays, List } from 'lucide-react';

import { thisWeek } from '@/utils/datetime';

import { useTrainingFilters } from '@/lib/nuqs';

import PageHeader, { AddButton } from '@/components/PageHeader';

import { UpsertSession } from './UpsertSession';

export default function SessionHeader() {
  const t = useTranslations('training.header');
  const [{ view }, setSearchParams] = useTrainingFilters();

  return (
    <PageHeader title={t('title')}>
      <ButtonGroup variant="outline" attached>
        <IconButton
          aria-label={t('listView')}
          aria-pressed={view === 'list'}
          colorPalette="blue"
          variant={view === 'list' ? 'solid' : 'outline'}
          // Back to the default window: the list reads the whole year.
          onClick={() =>
            setSearchParams({ view: null, from: null, to: null, page: 1 })
          }
        >
          <List />
        </IconButton>
        <IconButton
          aria-label={t('calendarView')}
          aria-pressed={view === 'calendar'}
          colorPalette="blue"
          variant={view === 'calendar' ? 'solid' : 'outline'}
          onClick={() =>
            setSearchParams({ view: 'calendar', ...thisWeek(), page: 1 })
          }
        >
          <CalendarDays />
        </IconButton>
      </ButtonGroup>
      <AddButton
        resource="training"
        onClick={() =>
          UpsertSession.open('new-session', {
            action: 'Create',
            item: { session_id: '' },
          })
        }
      >
        {t('newSession')}
      </AddButton>
    </PageHeader>
  );
}
