'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import {
  Badge,
  type BadgeProps,
  Button,
  ButtonGroup,
  HStack,
  List,
  Span,
  VStack,
} from '@chakra-ui/react';
import { isNotNil } from 'es-toolkit';
import { CalendarDays } from 'lucide-react';

import { ACTIVITY_KIND_SELECTION, ALL } from '@/utils/constants';
import { formatDate } from '@/utils/datetime';
import { ActivityKind, TestTypeUnit } from '@/utils/enum';
import { getColor } from '@/utils/helper';

import { usePerformanceFilters } from '@/lib/nuqs';

import Pagination from '@/components/Pagination';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import Weekday from '@/components/Weekday';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';
import type { ActivityRecord } from '@/types/performance';

const KIND_BADGE: Record<
  ActivityKind,
  Pick<BadgeProps, 'variant' | 'colorPalette'>
> = {
  [ActivityKind.TRAINING]: { variant: 'subtle', colorPalette: 'blue' },
  [ActivityKind.TEST]: { variant: 'subtle', colorPalette: 'green' },
  [ActivityKind.MATCH]: { variant: 'outline' },
};

/** Symbol after a test result in the summary: `12.3s`, `85%`, `4.2m`. */
function unitSuffix(unit: string) {
  switch (unit) {
    case TestTypeUnit.PERCENT:
      return '%';
    case TestTypeUnit.SECONDS:
      return 's';
    case TestTypeUnit.METERS:
      return 'm';
    default:
      return '';
  }
}

export default function ActivityLog({
  records,
}: {
  records: Array<ActivityRecord>;
}) {
  const t = useTranslations('performance.activity');
  const te = useTranslations('enums');
  const [{ kind, page }, setSearchParams] = usePerformanceFilters();

  const filters: Array<{ label: string; value: Array<ActivityKind> }> = [
    { label: te('all'), value: [] },
    ...ACTIVITY_KIND_SELECTION.map(({ value }) => ({
      label: t(`filters.${value}`),
      value: [value],
    })),
  ];

  const predicate = useCallback(
    (record: ActivityRecord) => kind.length === 0 || kind.includes(record.kind),
    [kind],
  );
  const { currentData, totalCount } = useTableState(records, predicate, page);

  const details = (item: ActivityRecord) => {
    switch (item.kind) {
      case ActivityKind.TRAINING:
        return [
          item.location,
          isNotNil(item.duration_hours) &&
            t('hours', { hours: item.duration_hours }),
          item.reason,
        ]
          .filter(Boolean)
          .join(' · ');
      case ActivityKind.TEST:
        return item.results
          .map(
            ({ name, result, unit }) => `${name} ${result}${unitSuffix(unit)}`,
          )
          .join(' · ');
      case ActivityKind.MATCH:
        return [
          t('versus', { opponent: item.opponent }),
          t('matchLine', {
            points: item.points_scored,
            rebounds: item.rebounds,
            assists: item.assists,
          }),
        ].join(' · ');
    }
  };

  const outcome = (item: ActivityRecord) => {
    switch (item.kind) {
      case ActivityKind.TRAINING:
        return item.status
          ? {
              text: enumLabel(te, 'attendanceStatus', item.status),
              color: `${getColor(item.status)}.fg`,
            }
          : { text: t('notRecorded'), color: 'fg.muted' };
      case ActivityKind.TEST:
        return {
          text: t('testCount', { count: item.results.length }),
          color: 'fg.muted',
        };
      case ActivityKind.MATCH:
        return {
          text: `${enumLabel(te, 'matchResult', item.result)} ${item.score}`,
          color: `${getColor(item.result)}.fg`,
        };
    }
  };

  return (
    <Card
      title={t('title')}
      description={t('description')}
      action={
        <ButtonGroup
          size="xs"
          variant="outline"
          attached
          role="group"
          aria-label={t('filterLabel')}
        >
          {filters.map(({ label, value }) => {
            const active = (kind[0] ?? ALL.value) === (value[0] ?? ALL.value);
            return (
              <Button
                key={label}
                variant={active ? 'solid' : 'outline'}
                aria-pressed={active}
                onClick={() => setSearchParams({ kind: value, page: 1 })}
              >
                {label}
              </Button>
            );
          })}
        </ButtonGroup>
      }
    >
      {totalCount === 0 ? (
        <EmptyState
          icon={<CalendarDays />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      ) : (
        <VStack alignItems="stretch">
          <List.Root variant="plain" fontSize="sm">
            {currentData.map((item, index) => {
              const { text, color } = outcome(item);
              return (
                // On phones the details drop to a line of their own.
                <List.Item
                  key={item.id}
                  display="flex"
                  alignItems="center"
                  flexWrap="wrap"
                  columnGap={3}
                  rowGap={1}
                  paddingBlock={3}
                  borderTopWidth={index ? 1 : 0}
                >
                  <HStack
                    minWidth={{ md: 32 }}
                    whiteSpace="nowrap"
                    color="fg.muted"
                    fontVariantNumeric="tabular-nums"
                  >
                    <Span>{formatDate(item.date)}</Span>
                    <Weekday date={item.date} />
                  </HStack>
                  <Badge {...KIND_BADGE[item.kind]}>
                    {t(`kinds.${item.kind}`)}
                  </Badge>
                  <Span
                    order={{ base: 1, md: 0 }}
                    flexGrow={1}
                    flexBasis={{ base: 'full', md: 0 }}
                    minWidth={0}
                    overflowWrap="anywhere"
                  >
                    {details(item)}
                  </Span>
                  <Span
                    marginLeft="auto"
                    whiteSpace="nowrap"
                    fontVariantNumeric="tabular-nums"
                    color={color}
                  >
                    {text}
                  </Span>
                </List.Item>
              );
            })}
          </List.Root>
          <Pagination
            count={totalCount}
            page={page}
            onPageChange={setSearchParams}
          />
        </VStack>
      )}
    </Card>
  );
}
