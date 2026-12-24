'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Chart, useChart } from '@chakra-ui/charts';
import { parseISO } from 'date-fns';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ATTENDANCE_TARGET_RATE } from '@/utils/constants';
import { formatDay } from '@/utils/datetime';

import type { MonthlyAttendance } from '@/types/performance';

const TARGET_KEY = 'target' as const;

export default function AttendanceTrendChart({
  records,
  subject,
}: {
  records: Array<MonthlyAttendance>;
  /** Legend label for the player's line: "You" or their name. */
  subject: string;
}) {
  const t = useTranslations('performance.attendance');
  const locale = useLocale();
  // "Feb" within one year, "Feb 26" across years; `parseISO` keeps the day local.
  const data = useMemo(() => {
    const years = new Set(records.map(({ month }) => month.slice(0, 4)));
    const pattern = years.size > 1 ? 'MMM yy' : 'MMM';
    return records.map((record) => ({
      ...record,
      [TARGET_KEY]: ATTENDANCE_TARGET_RATE,
      label: formatDay(parseISO(`${record.month}-01`), pattern, locale),
    }));
  }, [records, locale]);
  const chart = useChart({
    data,
    series: [
      { name: 'player', color: 'green.500', label: subject },
      {
        name: 'team',
        color: 'gray.400',
        label: t('team'),
        strokeDasharray: '4 4',
      },
      // Drawn as the reference line; listed here for the legend.
      {
        name: TARGET_KEY,
        color: 'orange.500',
        label: t('target', { rate: ATTENDANCE_TARGET_RATE }),
      },
    ],
  });

  return (
    <Chart.Root chart={chart} maxHeight="xs">
      <LineChart data={chart.data} responsive>
        <CartesianGrid
          stroke={chart.color('border')}
          vertical={false}
          strokeDasharray="2 2"
        />
        <XAxis
          axisLine={false}
          tickLine={false}
          dataKey={chart.key('label')}
          stroke={chart.color('border')}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          domain={[0, 100]}
          ticks={[0, 50, 100]}
          width={40}
          tickFormatter={(value) => `${value}%`}
        />
        <Tooltip content={<Chart.Tooltip />} />
        <Legend
          content={({ payload = [] }) => (
            <Chart.Legend
              payload={[...payload, { value: TARGET_KEY, dataKey: TARGET_KEY }]}
            />
          )}
        />
        <ReferenceLine
          y={ATTENDANCE_TARGET_RATE}
          stroke={chart.color('orange.500')}
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        {chart.series
          .filter(({ name }) => name !== TARGET_KEY)
          .map((item) => (
            <Line
              key={item.name}
              type="monotone"
              connectNulls
              isAnimationActive={false}
              dataKey={chart.key(item.name)}
              stroke={chart.color(item.color)}
              strokeDasharray={item.strokeDasharray}
              strokeWidth={item.name === 'player' ? 2.5 : 1.5}
              dot={
                item.name === 'player' && {
                  r: 4,
                  fill: chart.color(item.color),
                  strokeWidth: 0,
                }
              }
            />
          ))}
      </LineChart>
    </Chart.Root>
  );
}
