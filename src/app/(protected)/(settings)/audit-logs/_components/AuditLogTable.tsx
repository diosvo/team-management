'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Stack, Text } from '@chakra-ui/react';
import { ScrollText } from 'lucide-react';

import {
  AUDIT_LOG_LIMIT,
  LOCALE_DATE_FORMAT,
  LOCALE_TIME_FORMAT,
} from '@/utils/constants';
import { formatDate, formatDatetime } from '@/utils/datetime';
import { buildPredicate } from '@/utils/filters';
import { getColor } from '@/utils/helper';

import { useAuditLogFilters } from '@/lib/nuqs';

import DataTable, { type Column } from '@/components/DataTable';
import HighlightText from '@/components/HighlightText';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';
import { useSessionContext } from '@/providers/session';
import type { AuditLogRow } from '@/types/audit';

import AuditChanges from './AuditChanges';
import { actorKey } from './AuditLogFilters';

import { describeAction } from '../_helpers/actions';
import useActionLabels from '../_helpers/use-action-labels';

/** Time first: rows from the same day read down the column */
const WHEN_FORMAT = `${LOCALE_TIME_FORMAT} ${LOCALE_DATE_FORMAT}`;

type AuditLogTableProps = {
  logs: Array<AuditLogRow>;
};

export default function AuditLogTable({ logs }: AuditLogTableProps) {
  const t = useTranslations('auditLogs');
  const tEnums = useTranslations('enums');
  const { user } = useSessionContext();
  const actionLabels = useActionLabels();
  const [{ q, page, status, actor, action }, setSearchParams] =
    useAuditLogFilters();

  const predicate = useMemo(() => {
    const matches = buildPredicate<AuditLogRow>({
      // Who, page and action have their own filters
      search: { query: q, fields: [(item) => item.target_id ?? ''] },
      match: { status, action },
    });
    return (item: AuditLogRow) =>
      matches(item) && (actor.length === 0 || actor.includes(actorKey(item)));
  }, [q, status, action, actor]);
  const { currentData, totalCount } = useTableState(logs, predicate, page);

  const columns: Array<Column<AuditLogRow>> = [
    {
      header: t('table.time'),
      cell: (item) => formatDatetime(item.occurred_at, WHEN_FORMAT),
    },
    {
      header: t('table.actor'),
      cell: (item) =>
        item.actor_id === user?.id ? t('me') : (item.actor_name ?? t('system')),
    },
    {
      header: t('table.page'),
      cell: (item) => describeAction(item.action, actionLabels).page,
    },
    {
      header: t('table.action'),
      cell: (item) => (
        // The raw name stays on hover, for matching against the code
        <Text as="span" title={item.action}>
          {describeAction(item.action, actionLabels).label}
        </Text>
      ),
    },
    {
      header: t('table.target'),
      cell: (item) =>
        item.target_id ? (
          <HighlightText query={q}>{item.target_id.slice(0, 8)}</HighlightText>
        ) : (
          '-'
        ),
    },
    {
      header: t('table.status'),
      cell: (item) => (
        <Text color={`${getColor(item.status)}.fg`}>
          {enumLabel(tEnums, 'auditStatus', item.status)}
        </Text>
      ),
    },
    {
      header: t('table.changes'),
      cell: (item) => (
        <Stack gap={0}>
          {item.changes && Object.keys(item.changes).length > 0 ? (
            <AuditChanges
              changes={item.changes}
              action={item.action}
              recordId={item.target_id}
            />
          ) : (
            <Text>{t('table.noChanges')}</Text>
          )}
          {item.reason && (
            <Text color="fg.muted" textStyle="xs">
              {t('table.reason', { reason: item.reason })}
            </Text>
          )}
          {item.rule_version && (
            <Text color="fg.muted" textStyle="xs">
              {t('table.ruleVersion', {
                date: formatDate(item.rule_version),
              })}
            </Text>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <>
      {logs.length >= AUDIT_LOG_LIMIT && (
        <Text color="fg.muted" textStyle="sm">
          {t('limited', { count: AUDIT_LOG_LIMIT })}
        </Text>
      )}
      <DataTable
        columns={columns}
        rowId={(item) => item.audit_id}
        currentData={currentData}
        totalCount={totalCount}
        page={page}
        onPageChange={setSearchParams}
        empty={{ title: t('table.empty'), icon: <ScrollText /> }}
      />
    </>
  );
}
