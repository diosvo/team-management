'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Chart, useChart } from '@chakra-ui/charts';
import {
  LabelList,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { formatDayHint } from '@/utils/datetime';

import type { TestTypeProgress } from '@/types/performance';

export default function TestProgressChart({
  type,
  subject,
}: {
  type: TestTypeProgress;
  /** Legend label for the player's line: "You" or their name. */
  subject: string;
}) {
  const t = useTranslations('performance.testing');
  const locale = useLocale();
  // Axis label per testing day: "8 Aug" / "8 thg 8".
  const data = useMemo(
    () =>
      type.series.map((point) => ({
        ...point,
        short_date: formatDayHint(point.date, locale),
      })),
    [type.series, locale],
  );
  const chart = useChart({
    data,
    series: [
      { name: 'result', color: 'fg', label: subject },
      {
        name: 'team_avg',
        color: 'gray.400',
        label: t('teamAverage'),
        strokeDasharray: '4 4',
      },
    ],
  });

  return (
    <Chart.Root chart={chart} maxHeight="xs">
      <LineChart data={chart.data} responsive>
        <XAxis
          tickLine={false}
          padding={{ left: 24, right: 24 }}
          dataKey={chart.key('short_date')}
          stroke={chart.color('border')}
        />
        {/* Better is always up, also when a lower result is better. */}
        <YAxis
          hide
          reversed={type.lower_is_better}
          domain={['auto', 'auto']}
          padding={{ top: 24, bottom: 16 }}
        />
        <Tooltip content={<Chart.Tooltip />} />
        <Legend content={<Chart.Legend />} />
        {chart.series.map((item) => (
          <Line
            key={item.name}
            type="monotone"
            connectNulls
            isAnimationActive={false}
            dataKey={chart.key(item.name)}
            stroke={chart.color(item.color)}
            strokeDasharray={item.strokeDasharray}
            strokeWidth={item.name === 'result' ? 2.5 : 1.5}
            dot={
              item.name === 'result' && {
                r: 4,
                fill: chart.color(item.color),
                strokeWidth: 0,
              }
            }
          >
            {item.name === 'result' && (
              <LabelList
                position="top"
                offset={10}
                dataKey={chart.key('result')}
                fill={chart.color('fg')}
                fontWeight={600}
              />
            )}
          </Line>
        ))}
      </LineChart>
    </Chart.Root>
  );
}
