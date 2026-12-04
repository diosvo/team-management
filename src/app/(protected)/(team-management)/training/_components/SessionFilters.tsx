'use client';

import { useTranslations } from 'next-intl';

import {
  ESTABLISHED_DATE,
  SESSION_STATUS_SELECTION,
  SESSION_TYPE_SELECTION,
} from '@/utils/constants';
import { SessionStatus } from '@/utils/enum';

import { useTrainingFilters } from '@/lib/nuqs';

import Filters from '@/components/filters/Filters';
import usePermissions from '@/hooks/use-permissions';
import { useSelection } from '@/i18n/enums';
import type { FilterDef } from '@/types/filters';

export default function SessionFilters() {
  const t = useTranslations('training.filters');
  const tc = useTranslations('common');
  const statusOptions = useSelection(SESSION_STATUS_SELECTION, 'sessionStatus');
  const { can } = usePermissions();
  const [values, setSearchParams] = useTrainingFilters();
  const typeOptions = useSelection(SESSION_TYPE_SELECTION, 'sessionType');

  const FILTERS: Array<FilterDef> = [
    // The calendar shows one week and brings its own navigation.
    ...(values.view === 'calendar'
      ? []
      : [
          {
            key: 'range',
            label: t('time'),
            control: { type: 'date-range', min: ESTABLISHED_DATE },
          } satisfies FilterDef,
        ]),
    {
      key: 'status',
      label: tc('status'),
      control: {
        type: 'checkbox-group',
        // Viewers never receive drafts, so there is nothing to filter.
        options: can('training', 'edit')
          ? statusOptions
          : statusOptions.filter(({ value }) => value !== SessionStatus.DRAFT),
      },
    },
    {
      key: 'type',
      label: t('type'),
      control: { type: 'checkbox-group', options: typeOptions },
    },
  ];

  return (
    <Filters
      filters={FILTERS}
      values={values}
      defaults={useTrainingFilters.defaults}
      onApply={(next) => setSearchParams({ ...next, page: 1 })}
    />
  );
}
