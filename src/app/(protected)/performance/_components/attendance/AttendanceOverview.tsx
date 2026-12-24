'use client';

import { useTranslations } from 'next-intl';
import {
  HStack,
  List,
  Progress,
  Separator,
  SimpleGrid,
  Span,
  Text,
  VStack,
} from '@chakra-ui/react';
import { CalendarCheck } from 'lucide-react';

import { TREND_WINDOW_DAYS } from '@/utils/constants';
import { AttendanceStatus } from '@/utils/enum';
import { colorRank, getColor } from '@/utils/helper';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { enumLabel } from '@/i18n/enums';
import type { AttendanceOverview as AttendanceOverviewData } from '@/types/performance';

import { AttendanceTrendChart } from '../LazyCharts';

export default function AttendanceOverview({
  data,
  subject,
}: {
  data: AttendanceOverviewData;
  /** "You" on your own page, otherwise the player's name. */
  subject: string;
}) {
  const t = useTranslations('performance.attendance');
  const te = useTranslations('enums');
  const { trend } = data;

  const breakdown = [
    { status: AttendanceStatus.ON_TIME, count: data.on_time },
    { status: AttendanceStatus.ABSENT, count: data.absent },
  ];

  return (
    <SimpleGrid columns={{ base: 1, lg: 3 }} gap={6}>
      <Card
        gridColumn={{ lg: 'span 2' }}
        title={t('trendTitle')}
        description={
          trend
            ? t.rich('trendSummary', {
                recent: trend.recent,
                previous: trend.previous,
                weeks: TREND_WINDOW_DAYS / 7,
                rate: (chunks) => (
                  <Span
                    fontWeight="semibold"
                    color={`${colorRank(trend.recent)}.fg`}
                  >
                    {chunks}
                  </Span>
                ),
              })
            : t('trendDescription')
        }
      >
        {data.monthly.length > 0 ? (
          <AttendanceTrendChart records={data.monthly} subject={subject} />
        ) : (
          <EmptyState
            icon={<CalendarCheck />}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
          />
        )}
      </Card>

      <Card title={t('breakdownTitle')} description={t('breakdownDescription')}>
        <VStack alignItems="stretch" gap={4}>
          {breakdown.map(({ status, count }) => (
            <Progress.Root
              key={status}
              size="sm"
              shape="full"
              colorPalette={getColor(status)}
              value={count}
              max={Math.max(data.total, 1)}
            >
              <HStack justifyContent="space-between" marginBottom={1}>
                <Progress.Label fontWeight="normal">
                  {enumLabel(te, 'attendanceStatus', status)}
                </Progress.Label>
                <Progress.ValueText
                  fontSize="sm"
                  fontWeight="normal"
                  fontVariantNumeric="tabular-nums"
                >
                  {count}
                </Progress.ValueText>
              </HStack>
              <Progress.Track>
                <Progress.Range />
              </Progress.Track>
            </Progress.Root>
          ))}

          {data.reasons.length > 0 && (
            <>
              <Separator />
              <VStack alignItems="stretch">
                <Text fontSize="sm" fontWeight="semibold">
                  {t('reasonsTitle')}
                </Text>
                <List.Root variant="plain" gap={1.5} fontSize="sm">
                  {data.reasons.map(({ name, count }) => (
                    <List.Item
                      key={name ?? ''}
                      display="flex"
                      justifyContent="space-between"
                      gap={3}
                    >
                      <Span color={name ? undefined : 'fg.muted'}>
                        {name ?? t('unknownReason')}
                      </Span>
                      <Span fontVariantNumeric="tabular-nums">{count}</Span>
                    </List.Item>
                  ))}
                </List.Root>
              </VStack>
            </>
          )}
        </VStack>
      </Card>
    </SimpleGrid>
  );
}
