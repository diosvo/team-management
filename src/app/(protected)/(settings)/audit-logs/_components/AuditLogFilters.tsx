'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { subYears } from 'date-fns';
import { countBy, sortBy, uniqBy } from 'es-toolkit';

import { AUDIT_STATUS_SELECTION } from '@/utils/constants';
import { toIsoDay } from '@/utils/datetime';
import type { AuditStatus } from '@/utils/enum';

import { useAuditLogFilters } from '@/lib/nuqs';

import Filters from '@/components/filters/Filters';
import { useSelection } from '@/i18n/enums';
import { useSessionContext } from '@/providers/session';
import type { AuditLogRow } from '@/types/audit';
import type { FilterDef } from '@/types/filters';

import { actionOptions as toActionOptions } from '../_helpers/actions';
import { actorKey, actorLabel, SYSTEM_ACTOR } from '../_helpers/actor';
import { auditLogPredicate } from '../_helpers/predicate';
import useActionLabels from '../_helpers/use-action-labels';

type AuditLogFiltersProps = {
  logs: Array<AuditLogRow>;
};

export default function AuditLogFilters({ logs }: AuditLogFiltersProps) {
  const [values, setSearchParams] = useAuditLogFilters();
  const t = useTranslations('auditLogs');
  const actionLabels = useActionLabels();
  const { user } = useSessionContext();
  const statuses = useSelection(AUDIT_STATUS_SELECTION, 'auditStatus');

  // Applied values stay listed when no row in these dates has them
  const actorOptions = useMemo(() => {
    const labels = { me: t('me'), system: t('system') };
    const counts = countBy(logs, actorKey);
    const actors = [
      ...logs,
      ...values.actor.map((value) => ({
        actor_id: value === SYSTEM_ACTOR ? null : value,
        actor_name: null,
      })),
    ];
    return sortBy(
      uniqBy(actors, actorKey).map((actor) => ({
        value: actorKey(actor),
        label: actorLabel(actor, user?.id, labels),
        count: counts[actorKey(actor)] ?? 0,
      })),
      ['label'],
    );
  }, [logs, values.actor, t, user?.id]);
  const actionOptions = useMemo(() => {
    const counts = countBy(logs, ({ action }) => action);
    return toActionOptions(
      [...Object.keys(counts), ...values.action],
      actionLabels,
    ).map((option) => ({ ...option, count: counts[option.value] ?? 0 }));
  }, [logs, values.action, actionLabels]);
  const statusOptions = useMemo(() => {
    const counts = countBy(logs, ({ status }) => status);
    return statuses.map((option) => ({
      ...option,
      count: counts[option.value as AuditStatus] ?? 0,
    }));
  }, [logs, statuses]);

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
      control: { type: 'checkbox-group', options: actorOptions, chips: true },
    },
    {
      key: 'status',
      label: t('filters.status'),
      control: { type: 'checkbox-group', options: statusOptions, chips: true },
    },
    {
      key: 'action',
      label: t('filters.action'),
      control: {
        type: 'checkbox-group',
        options: actionOptions,
        searchPlaceholder: t('filters.searchActions'),
      },
    },
  ];

  return (
    <Filters
      filters={FILTERS}
      values={values}
      defaults={useAuditLogFilters.defaults}
      onApply={(next) => setSearchParams({ ...next, page: 1 })}
      searchPlaceholder={t('searchPlaceholder')}
      applyLabel={(draft) =>
        t('filters.show', {
          count: logs.filter(auditLogPredicate({ ...values, ...draft })).length,
        })
      }
      showApplied
    />
  );
}
