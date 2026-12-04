'use client';

import { useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge, Button, Span } from '@chakra-ui/react';
import { Repeat, WandSparkles } from 'lucide-react';

import { weekdayName } from '@/utils/datetime';
import { RepeatUnit } from '@/utils/enum';
import { getColor } from '@/utils/helper';

import { useCommonParams } from '@/lib/nuqs';
import { shortTime } from '@/lib/schedule';

import { removeTemplate } from '@/actions/session-template';
import DataTable, { type Column } from '@/components/DataTable';
import usePermissions from '@/hooks/use-permissions';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';
import type { SessionTemplateWithDetails } from '@/types/training-session';

import { GenerateSchedule } from './GenerateSchedule';
import { UpsertTemplate } from './UpsertTemplate';

export default function TemplatesTable({
  data,
}: {
  data: Array<SessionTemplateWithDetails>;
}) {
  const t = useTranslations('training.templates.table');
  const tc = useTranslations('common');
  const te = useTranslations('enums');
  const locale = useLocale();
  const { can } = usePermissions();
  const [{ page }, setSearchParams] = useCommonParams();

  const predicate = useCallback(() => true, []);
  const {
    items,
    currentData,
    selection,
    setSelection,
    totalCount,
    isPending,
    removeSelected,
  } = useTableState(data, predicate, page);

  const columns: Array<Column<SessionTemplateWithDetails>> = [
    {
      header: t('name'),
      cell: (item) => <Span fontWeight="medium">{item.name}</Span>,
    },
    {
      header: tc('type'),
      cell: (item) => (
        <Badge variant="subtle" colorPalette={getColor(item.type)}>
          {enumLabel(te, 'sessionType', item.type)}
        </Badge>
      ),
    },
    {
      header: t('when'),
      cell: (item) => {
        const time = `${shortTime(item.start_time)}-${shortTime(item.end_time)}`;
        if (item.repeat_unit === RepeatUnit.DAY) return time;
        const days = item.days_of_week
          .map((day) => weekdayName(day, 'EEE', locale))
          .join(', ');
        return `${days} ${time}`;
      },
    },
    {
      header: t('repeats'),
      cell: (item) =>
        t('every', { unit: item.repeat_unit, count: item.repeat_every }),
    },
    { header: t('venue'), cell: (item) => item.location?.name ?? '-' },
    {
      header: tc('status'),
      cell: (item) => (
        <Badge
          variant="surface"
          borderRadius="full"
          colorPalette={item.is_active ? 'green' : 'gray'}
        >
          {item.is_active ? t('active') : t('paused')}
        </Badge>
      ),
    },
    {
      header: t('schedule'),
      align: 'right',
      cell: (item) =>
        can('training', 'create') && item.is_active ? (
          <Button
            size="xs"
            variant="surface"
            onClick={(e) => {
              e.stopPropagation();
              GenerateSchedule.open('generate-schedule', { template: item });
            }}
          >
            <WandSparkles /> {t('generate')}
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rowId={(item) => item.template_id}
        currentData={currentData}
        totalCount={totalCount}
        page={page}
        onPageChange={setSearchParams}
        empty={{
          title: t('emptyTitle'),
          description: t('emptyDescription'),
          icon: <Repeat />,
        }}
        onRowClick={
          can('training', 'edit')
            ? (item) =>
                UpsertTemplate.open('update-template', {
                  action: 'Update',
                  item,
                })
            : undefined
        }
        selection={{
          canSelect: can('training', 'delete'),
          items,
          selection,
          setSelection,
          disabled: isPending,
          onDelete: () => removeSelected(removeTemplate, 'template'),
        }}
      />
      <UpsertTemplate.Viewport />
      <GenerateSchedule.Viewport />
    </>
  );
}
