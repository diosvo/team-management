'use client';

import { useTranslations } from 'next-intl';
import { Chart, useChart } from '@chakra-ui/charts';
import { Box, Span, Text } from '@chakra-ui/react';
import { meanBy, sumBy } from 'es-toolkit';
import { ChartLine } from 'lucide-react';
import type { TooltipContentProps } from 'recharts';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ATTENDANCE_TARGET_RATE } from '@/utils/constants';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { AttendanceHistoryRecord } from '@/types/analytics';

import TrendLegend from './TrendLegend';

export function CustomTooltip(
  props: Partial<TooltipContentProps<string, string>>,
) {
  const t = useTranslations('dashboard.attendanceTrend');

  const { active, payload } = props;
  const [first] = payload ?? [];

  if (!active || !first) return null;
  const entry = first.payload as AttendanceHistoryRecord;

  return (
    <Box backgroundColor="white" padding={2} borderRadius="sm" boxShadow="sm">
      <Text
        color={
          Number(entry.present_rate) >= ATTENDANCE_TARGET_RATE ? 'green' : 'red'
        }
        marginBottom={2}
      >
        {entry.present_rate}%
      </Text>
      <Text>
        {t('attended', { attended: entry.attended, total: entry.total })}
      </Text>
    </Box>
  );
}

export function TargetDot({
  cx,
  cy,
  payload,
  color,
}: {
  color: string;
  cx?: number;
  cy?: number;
  payload?: AttendanceHistoryRecord;
}) {
  const below = (payload?.present_rate ?? 0) < ATTENDANCE_TARGET_RATE;

  return (
    <circle
      cx={cx}
      cy={cy}
      r={3}
      stroke={color}
      strokeWidth={1.5}
      fill={below ? 'white' : color}
    />
  );
}

export const MONTHLY_THRESHOLD = 16; // sessions; above it, one point per month

/** Sums sessions per month (`date` is dd/MM/yyyy), oldest first. */
export function byMonth(
  records: Array<AttendanceHistoryRecord>,
): Array<AttendanceHistoryRecord> {
  const months = new Map<string, AttendanceHistoryRecord>();

  for (const record of [...records].reverse()) {
    const key = record.date.slice(3);
    const [month] = record.short_date.split(' ');
    const sum = months.get(key) ?? {
      ...record,
      short_date: `${month} '${key.slice(-2)}`,
      total: 0,
      on_time: 0,
      late: 0,
      absent: 0,
      attended: 0,
    };
    sum.total += record.total;
    sum.on_time += record.on_time;
    sum.late += record.late;
    sum.absent += record.absent;
    sum.attended += record.attended;
    sum.present_rate = Math.round((sum.attended / sum.total) * 1000) / 10;
    months.set(key, sum);
  }

  return [...months.values()];
}

export default function AttendanceTrend({
  records,
}: {
  records: Array<AttendanceHistoryRecord>;
}) {
  const t = useTranslations('dashboard.attendanceTrend');
  const monthly = records.length > MONTHLY_THRESHOLD;
  const chart = useChart({
    data: monthly ? byMonth(records) : [...records].reverse(),
    series: [
      { name: 'present_rate', color: 'green.solid', label: t('rate') },
      { name: 'absent', color: 'red.solid', label: t('absences') },
    ],
  });

  if (records.length === 0) {
    return (
      <Card height="full" title={t('title')} description={t('description')}>
        <EmptyState icon={<ChartLine />} title={t('empty')} />
      </Card>
    );
  }

  const avgRate = meanBy(records, ({ present_rate }) => present_rate);
  const rateColor = avgRate >= ATTENDANCE_TARGET_RATE ? 'green.600' : 'red.600';
  const colors = {
    rate: chart.color('green.solid'),
    absent: chart.color('red.solid'),
    target: chart.color('orange.solid'),
    background: chart.color('bg.panel'),
  };

  return (
    <Card
      height="full"
      title={t('title')}
      description={t.rich('summary', {
        rate: avgRate.toFixed(1),
        absences: sumBy(records, ({ absent }) => absent),
        attendance: (chunks) => (
          <Span color={rateColor} fontWeight="medium">
            {chunks}
          </Span>
        ),
        absent: (chunks) => (
          <Span color="red.600" fontWeight="medium">
            {chunks}
          </Span>
        ),
      })}
    >
      <Chart.Root chart={chart} maxHeight="sm">
        <ComposedChart data={chart.data} responsive>
          <CartesianGrid
            stroke={chart.color('border')}
            vertical={false}
            strokeDasharray="2 2"
          />
          <XAxis
            axisLine={false}
            tickLine={false}
            dataKey={chart.key('short_date')}
            stroke={chart.color('border')}
          />
          <YAxis yAxisId="rate" domain={[0, 100]} hide />
          <YAxis
            yAxisId="absent"
            orientation="right"
            allowDecimals={false}
            hide
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar
            yAxisId="absent"
            isAnimationActive={false}
            dataKey={chart.key('absent')}
            fill={colors.absent}
            fillOpacity={0.8}
            radius={4}
            maxBarSize={36}
          >
            <LabelList dataKey={chart.key('absent')} position="top" />
          </Bar>
          <ReferenceLine
            yAxisId="rate"
            y={ATTENDANCE_TARGET_RATE}
            stroke={colors.target}
            strokeDasharray="4 3"
          />
          <Line
            yAxisId="rate"
            type="monotone"
            isAnimationActive={false}
            dataKey={chart.key('present_rate')}
            stroke={colors.rate}
            strokeWidth={2}
            dot={<TargetDot color={colors.rate} />}
          />
        </ComposedChart>
      </Chart.Root>
      <TrendLegend colors={colors} />
    </Card>
  );
}
