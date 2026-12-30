'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { VisuallyHidden } from '@chakra-ui/react';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

import { formatDatetime } from '@/utils/datetime';
import { buildPredicate } from '@/utils/filters';
import { canonicalUnit } from '@/utils/progression';

import { useTestTypeFilters } from '@/lib/nuqs';

import { removeTestType } from '@/actions/test-type';
import DataTable, { type Column } from '@/components/DataTable';
import HighlightText from '@/components/HighlightText';
import type { TestType } from '@/drizzle/schema';
import usePermissions from '@/hooks/use-permissions';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';

import { UpsertTestType } from './UpsertTestType';

export default function TestTypeTable({ data }: { data: Array<TestType> }) {
  const t = useTranslations('periodicTesting.testTypes');
  const tCommon = useTranslations('common');
  const tEnums = useTranslations('enums');
  const locale = useLocale();
  const { can, isGuest } = usePermissions();
  const [{ q, page, unit }, setSearchParams] = useTestTypeFilters();

  // Old `times` rows filter and edit as `reps`.
  const types = useMemo(
    () => data.map((item) => ({ ...item, unit: canonicalUnit(item.unit) })),
    [data],
  );
  const predicate = useMemo(
    () =>
      buildPredicate<TestType>({
        search: { query: q, fields: ['name'] },
        match: { unit },
      }),
    [q, unit],
  );
  const {
    items,
    currentData,
    selection,
    setSelection,
    totalCount,
    isPending,
    removeSelected,
  } = useTableState(types, predicate, page);

  const columns: Array<Column<TestType>> = [
    {
      header: tCommon('name'),
      cell: (item) => <HighlightText query={q}>{item.name}</HighlightText>,
    },
    {
      header: t('unit'),
      cell: (item) => enumLabel(tEnums, 'testTypeUnit', item.unit),
    },
    {
      header: t('progress'),
      cell: (item) =>
        enumLabel(
          tEnums,
          'testDirection',
          item.higher_is_better ? 'higher' : 'lower',
        ),
    },
    {
      header: t('target'),
      cell: (item) => (item.target == null ? '-' : Number(item.target)),
    },
    {
      header: t('lastUpdated'),
      cell: (item) => formatDatetime(item.updated_at),
    },
    {
      // Screen readers only: the cell repeats "Last Updated"
      header: <VisuallyHidden>{t('relativeTime')}</VisuallyHidden>,
      cell: (item) =>
        formatDistanceToNow(item.updated_at, {
          addSuffix: true,
          locale: locale === 'vi' ? vi : undefined,
        }),
      cellProps: { color: 'GrayText' },
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rowId={(item) => item.type_id}
        currentData={currentData}
        totalCount={totalCount}
        page={page}
        onPageChange={setSearchParams}
        empty={{ title: t('empty') }}
        onRowClick={
          isGuest
            ? undefined
            : (item) =>
                UpsertTestType.open('update-test-type', {
                  action: 'Update',
                  item,
                })
        }
        selection={{
          canSelect: can('periodic-testing', 'delete'),
          items,
          selection,
          setSelection,
          disabled: isPending,
          onDelete: () => removeSelected(removeTestType, 'test type'),
        }}
      />
      <UpsertTestType.Viewport />
    </>
  );
}
