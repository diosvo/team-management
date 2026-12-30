'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { subYears } from 'date-fns';
import { sortBy, uniqBy } from 'es-toolkit';

import { AUDIT_STATUS_SELECTION } from '@/utils/constants';
import { toIsoDay } from '@/utils/datetime';

import { useAuditLogFilters } from '@/lib/nuqs';

import Filters from '@/components/filters/Filters';
import { useSelection } from '@/i18n/enums';
import { useSessionContext } from '@/providers/session';
import type { AuditLogRow } from '@/types/audit';
import type { FilterDef } from '@/types/filters';

import { actionOptions as toActionOptions } from '../_helpers/actions';
import { actorKey, actorLabel } from '../_helpers/actor';
import useActionLabels from '../_helpers/use-action-labels';

type AuditLogFiltersProps = {
  logs: Array<AuditLogRow>;
};

export default function AuditLogFilters({ logs }: AuditLogFiltersProps) {
  const [values, setSearchParams] = useAuditLogFilters();
  const t = useTranslations('auditLogs');
  const actionLabels = useActionLabels();
  const { user } = useSessionContext();
  const statusOptions = useSelection(AUDIT_STATUS_SELECTION, 'auditStatus');

  const actorOptions = useMemo(() => {
    const labels = { me: t('me'), system: t('system') };
    return sortBy(
      uniqBy(logs, actorKey).map((log) => ({
        value: actorKey(log),
        label: actorLabel(log, user?.id, labels),
      })),
      ['label'],
    );
  }, [logs, t, user?.id]);
  const actionOptions = useMemo(
    () =>
      toActionOptions(
        logs.map(({ action }) => action),
        actionLabels,
      ),
    [logs, actionLabels],
  );

  const FILTERS: Array<FilterDef> = [
    {
      key: 'date',
      label: t('filters.date'),
      // Rows are kept for 1 year
      control: { type: 'date-range', min: toIsoDay(subYears(new Date(), 1)) },
    },
    {
      key: 'actor',
      label: t('filters.actor'),
      control: { type: 'checkbox-group', options: actorOptions },
    },
    {
      key: 'status',
      label: t('filters.status'),
      control: { type: 'checkbox-group', options: statusOptions, chips: true },
    },
    {
      key: 'action',
      label: t('filters.action'),
      control: { type: 'checkbox-group', options: actionOptions },
    },
  ];

  return (
    <Filters
      filters={FILTERS}
      values={values}
      defaults={useAuditLogFilters.defaults}
      onApply={(next) => setSearchParams({ ...next, page: 1 })}
      searchPlaceholder={t('searchPlaceholder')}
    />
  );
}
