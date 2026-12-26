import { Chart, useChart } from '@chakra-ui/charts';
import { Span, Table } from '@chakra-ui/react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Card } from '@/components/ui/card';

import { Flag, SiteBadge, StatusBadge } from './badges';
import {
  formatDay,
  formatHour,
  formatNumber,
  formatShare,
  SITE_KEYS,
  SITES,
} from './format';
import type { Report, SiteSummary } from './types';

const HOUR = 60 * 60;
/** Longer spans would show the same hour twice. */
const HOURLY_LIMIT = 23 * HOUR;

/** Requests per hour for short windows, per day for longer ones; quiet times count as 0. */
export const groupTimeline = ({ timeline }: Pick<Report, 'timeline'>) => {
  const start = timeline[0]?.at ?? 0;
  const end = timeline.at(-1)?.at ?? 0;
  const toLabel = end - start > HOURLY_LIMIT ? formatDay : formatHour;
  const groups = new Map<
    string,
    { label: string; portal: number; intro: number }
  >();
  for (let at = start; at < end; at += HOUR) {
    const label = toLabel(at);
    groups.set(label, { label, portal: 0, intro: 0 });
  }
  for (const { at, portal, intro } of timeline) {
    const label = toLabel(at);
    const group = groups.get(label) ?? { label, portal: 0, intro: 0 };
    group.portal += portal;
    group.intro += intro;
    groups.set(label, group);
  }
  return [...groups.values()];
};

export const Timeline = ({ report }: { report: Report }) => {
  const chart = useChart({
    data: groupTimeline(report),
    series: SITE_KEYS.map((site) => ({
      name: site,
      label: SITES[site].label,
      color: `${SITES[site].color}.600`,
    })),
  });
  return (
    <Card title="Suspicious requests over time">
      <Chart.Root chart={chart} height="64">
        <LineChart data={chart.data} responsive>
          <CartesianGrid
            vertical={false}
            stroke={chart.color('border.muted')}
          />
          <XAxis dataKey={chart.key('label')} tickLine={false} />
          <YAxis
            width={40}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ stroke: chart.color('border') }}
            content={<Chart.Tooltip />}
          />
          <Legend itemSorter={null} content={<Chart.Legend />} />
          {chart.series.map(({ name, color }) => (
            <Line
              key={name}
              type="monotone"
              dataKey={chart.key(name)}
              stroke={chart.color(color)}
              strokeWidth={2}
              dot={{ r: 3, fill: chart.color(color) }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </Chart.Root>
    </Card>
  );
};

const METRICS: Array<{
  key: string;
  label: React.ReactNode;
  value: (site: SiteSummary) => React.ReactNode;
}> = [
  {
    key: 'ips',
    label: 'Suspicious IPs',
    value: (site) => formatShare(site.flaggedIps, site.ips),
  },
  {
    key: 'requests',
    label: 'Suspicious requests',
    value: (site) => formatShare(site.flaggedRequests, site.requests),
  },
  {
    key: 'probes',
    label: 'Requests to probe URLs',
    value: (site) => formatNumber(site.probes),
  },
  {
    key: '4xx',
    label: <StatusBadge status="4xx" />,
    value: (site) => formatNumber(site.errors4),
  },
  {
    key: '5xx',
    label: <StatusBadge status="5xx" />,
    value: (site) => formatNumber(site.errors5),
  },
  {
    key: 'signIns',
    label: 'Failed sign-ins',
    value: (site) =>
      site.failedSignIns === null ? '–' : formatNumber(site.failedSignIns),
  },
  {
    key: 'visitors',
    label: 'Visitors, bots included',
    value: (site) => formatNumber(site.visitors),
  },
  {
    key: 'countries',
    label: 'Visitors by top countries',
    value: (site) =>
      site.countries.map(({ code, visitors }) => (
        <Span key={code} marginStart={3}>
          <Flag code={code} /> {formatNumber(visitors)}
        </Span>
      )),
  },
];

export const Compare = ({ sites }: Pick<Report, 'sites'>) => (
  <Card title="Compare the two sites">
    <Table.Root size="sm">
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeader>Metric</Table.ColumnHeader>
          {SITE_KEYS.map((site) => (
            <Table.ColumnHeader key={site} textAlign="end">
              <SiteBadge site={site} full />
            </Table.ColumnHeader>
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {METRICS.map(({ key, label, value }) => (
          <Table.Row key={key}>
            <Table.Cell>{label}</Table.Cell>
            {SITE_KEYS.map((site) => (
              <Table.Cell key={site} textAlign="end" whiteSpace="nowrap">
                {value(sites[site])}
              </Table.Cell>
            ))}
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  </Card>
);
