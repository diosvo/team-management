'use client';

import { useTranslations } from 'next-intl';
import { Badge, HStack, Span, Stat, Text, VStack } from '@chakra-ui/react';
import { GamepadDirectional } from 'lucide-react';

import { MATCH_AVERAGE_FIELDS, MATCH_STAT_FIELDS } from '@/utils/constants';
import { formatDate } from '@/utils/datetime';
import { paginateData } from '@/utils/filters';
import { getColor } from '@/utils/helper';

import { usePerformanceFilters } from '@/lib/nuqs';

import DataTable, { type Column } from '@/components/DataTable';
import StatAbbr from '@/components/StatAbbr';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { enumLabel } from '@/i18n/enums';
import type {
  MatchesOverview,
  MatchPerformanceRecord,
} from '@/types/performance';

import { MatchStatsChart } from '../LazyCharts';

export default function MatchPerformance({ data }: { data: MatchesOverview }) {
  const t = useTranslations('performance.matches');
  const ts = useTranslations('matches.boxScore');
  const te = useTranslations('enums');
  const [{ page }, setSearchParams] = usePerformanceFilters();

  if (data.records.length === 0) {
    return (
      <Card title={t('title')}>
        <EmptyState
          icon={<GamepadDirectional />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      </Card>
    );
  }

  // Newest first in the table; the chart keeps chronological order.
  const records = [...data.records].reverse();
  const currentData = paginateData(records, page);

  const columns: Array<Column<MatchPerformanceRecord>> = [
    { header: t('columns.date'), cell: (item) => formatDate(item.date) },
    {
      header: t('columns.opponent'),
      cell: (item) => (
        <Span whiteSpace="nowrap">
          {t('versus', { opponent: item.opponent })}
        </Span>
      ),
    },
    {
      header: t('columns.league'),
      cell: (item) =>
        item.league ?? <Text color="fg.muted">{t('friendly')}</Text>,
    },
    { header: t('columns.location'), cell: (item) => item.location ?? '-' },
    {
      header: t('columns.score'),
      cell: (item) => (
        <HStack whiteSpace="nowrap" fontVariantNumeric="tabular-nums">
          <Span>{item.score}</Span>
          <Badge size="xs" colorPalette={getColor(item.result)}>
            {enumLabel(te, 'matchResult', item.result)}
          </Badge>
        </HStack>
      ),
    },
    ...MATCH_STAT_FIELDS.map<Column<MatchPerformanceRecord>>(({ key }) => ({
      header: (
        <StatAbbr
          short={ts(`stats.${key}.short`)}
          label={ts(`stats.${key}.label`)}
        />
      ),
      align: 'right',
      cell: (item) => item[key],
    })),
  ];

  return (
    <VStack alignItems="stretch" gap={6}>
      <Card title={t('chartTitle')} description={t('chartDescription')}>
        <HStack
          gap={6}
          justifyContent={{ base: 'start', md: 'end' }}
          marginBottom={4}
        >
          {MATCH_AVERAGE_FIELDS.map(({ key }) => (
            <Stat.Root key={key} size="sm" flex="none">
              <Stat.Label>
                {t('average', { stat: ts(`stats.${key}.short`) })}
              </Stat.Label>
              <Stat.ValueText fontVariantNumeric="tabular-nums">
                {data.averages[key]}
              </Stat.ValueText>
            </Stat.Root>
          ))}
        </HStack>
        <MatchStatsChart records={data.records} />
      </Card>

      <Card title={t('boxScoresTitle')} description={t('boxScoresDescription')}>
        <DataTable
          borderWidth={0}
          columns={columns}
          rowId={(item) => item.match_id}
          currentData={currentData}
          totalCount={records.length}
          page={page}
          onPageChange={setSearchParams}
          empty={{ title: t('noBoxScores') }}
        />
      </Card>
    </VStack>
  );
}
