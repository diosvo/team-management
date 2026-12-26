import { Fragment } from 'react';
import { Link, List, Text } from '@chakra-ui/react';
import { countBy, sumBy } from 'es-toolkit';

import { Alert } from '@/components/ui/alert';
import { Stat, StatGroup } from '@/components/ui/stat';
import { Tooltip } from '@/components/ui/tooltip';

import { analyze } from './analysis';
import { Reasons } from './badges';
import { BanButton } from './ban';
import { useSuspectFilters } from './filters';
import {
  formatBanEnd,
  formatCount,
  formatNumber,
  LEVELS,
  SITE_KEYS,
  toPercent,
} from './format';
import type { Report } from './types';

/** With more IPs to ban, only the addresses are listed. */
const MAX_WITH_REASONS = 3;
const STATUS = { safe: 'success', watch: 'warning', danger: 'error' } as const;

export const Analysis = ({
  report,
  onOpen,
}: {
  report: Report;
  onOpen: (ip: string) => void;
}) => {
  const { status, title, points, toBan, action } = analyze(report);
  return (
    <>
      <Alert status={STATUS[status]} title={title} data-testid="analysis">
        <List.Root ps={4}>
          {points.map((point) => (
            <List.Item key={point}>{point}</List.Item>
          ))}
        </List.Root>
        {toBan.length > 0 && (
          <Text>
            <strong>Ban {formatCount(toBan.length, 'IP')}?</strong>{' '}
            {toBan.map((row) => (
              <Fragment key={row.ip}>
                <Link
                  as="button"
                  variant="underline"
                  onClick={() => onOpen(row.ip)}
                >
                  {row.ip}
                </Link>
                {toBan.length <= MAX_WITH_REASONS && (
                  <>
                    {' ('}
                    <Reasons reasons={row.reasons} />)
                  </>
                )}{' '}
              </Fragment>
            ))}
            <BanButton rows={toBan} report={report}>
              Copy ban command
            </BanButton>
          </Text>
        )}
        {action && (
          <Text>
            <strong>Next step:</strong> {action}
          </Text>
        )}
      </Alert>
      {report.alerts.map(({ ip, text }) => (
        <Alert
          key={`${ip} ${text}`}
          status="error"
          variant="surface"
          title={
            <>
              <Link as="button" onClick={() => onOpen(ip)}>
                {ip}
              </Link>
              : {text}
            </>
          }
        />
      ))}
    </>
  );
};

/** Key numbers; the IP counts also filter the table. */
export const Numbers = ({ report }: { report: Report }) => {
  const [, setFilters] = useSuspectFilters();
  const sites = SITE_KEYS.map((site) => report.sites[site]);
  const suspicious = sumBy(sites, (site) => site.flaggedRequests);
  const total = sumBy(sites, (site) => site.requests);
  const counts = countBy(report.ips, (row) => row.level);
  const { high = 0, medium = 0 } = counts;
  return (
    <StatGroup>
      <Stat
        label="Red alerts"
        value={report.alerts.length}
        color={report.alerts.length ? 'red' : 'green'}
      />
      <Stat
        label="Suspicious IPs"
        value={high + medium}
        onClick={() => setFilters(null)}
      />
      {(['high', 'medium'] as const).map((level) => (
        <Stat
          key={level}
          label={`${LEVELS[level].label} risk`}
          value={counts[level] ?? 0}
          color={LEVELS[level].color}
          onClick={() => setFilters({ level: [level], page: 1 })}
        />
      ))}
      <Stat
        label="Suspicious requests"
        value={toPercent(suspicious, total)}
        unit={`% (${formatNumber(suspicious)} / ${formatNumber(total)})`}
      />
      <Tooltip
        disabled={!report.banned?.length}
        content={report.banned?.map(({ ip, until }) => (
          <Text key={ip}>
            {ip} {formatBanEnd(until)}
          </Text>
        ))}
      >
        <Stat
          label="Banned by fail2ban"
          value={report.banned?.length ?? '–'}
          onClick={() => setFilters({ level: [], show: ['banned'], page: 1 })}
        />
      </Tooltip>
    </StatGroup>
  );
};
