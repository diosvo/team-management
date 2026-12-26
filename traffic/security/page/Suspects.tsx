import { Fragment, useMemo, useState } from 'react';
import { HStack, Link, Stack, Text } from '@chakra-ui/react';
import { ArrowDown, ArrowUp, ShieldCheck } from 'lucide-react';

import { paginateData } from '@/utils/filters';

import DataTable, { type Column } from '@/components/DataTable';
import Filters from '@/components/filters/Filters';
import HighlightText from '@/components/HighlightText';
import { Card } from '@/components/ui/card';

import { needsBan, toPriority } from './analysis';
import { Flag, LevelBadge, Reasons, SiteBadge } from './badges';
import { BanHeader, BanStatus } from './ban';
import { FILTER_DEFAULTS, FILTERS, useSuspectFilters } from './filters';
import { formatDateTime, formatNumber, SITE_KEYS } from './format';
import { filterIps, findUrl, parseQuery } from './search';
import type { Report, SuspectIp } from './types';

const PAGE_SIZE = 10;

const SORTS = {
  risk: toPriority,
  requests: (row: SuspectIp) =>
    (row.requests.portal ?? 0) + (row.requests.intro ?? 0),
  last: (row: SuspectIp) => row.last,
};
type Sort = { key: keyof typeof SORTS; descending: boolean };

/** Red edge for rows with a Ban button. */
const TABLE_CSS = {
  '& tbody tr:has([data-needs-ban]) td:first-of-type': {
    boxShadow: 'inset 3px 0 0 var(--chakra-colors-red-solid)',
  },
};

const ReasonCell = ({
  row,
  words,
}: {
  row: SuspectIp;
  words: Array<string>;
}) => {
  const url = findUrl(row, words);
  const more = row.reasons.length - 2;
  return (
    <>
      <Text>
        <Reasons reasons={row.reasons.slice(0, 2)} />
        {more > 0 && ` · +${more}`}
      </Text>
      {url && (
        <Text color="fg.muted" wordBreak="break-all">
          <HighlightText query={words}>{url}</HighlightText>
        </Text>
      )}
    </>
  );
};

export const Suspects = ({
  report,
  onOpen,
}: {
  report: Report;
  onOpen: (ip: string) => void;
}) => {
  const [filters, setFilters] = useSuspectFilters();
  const [sort, setSort] = useState<Sort>({ key: 'risk', descending: true });

  const rows = useMemo(() => {
    const value = SORTS[sort.key];
    const direction = sort.descending ? -1 : 1;
    return filterIps(report.ips, filters, report.updated).sort(
      (a, b) =>
        direction * (value(a, report) - value(b, report)) || b.last - a.last,
    );
  }, [report, filters, sort]);

  const { words } = useMemo(
    () => parseQuery(report.ips, filters.q),
    [report, filters.q],
  );

  /** Header that sorts by `key`; a second click reverses the order. */
  const sortable = (
    label: string,
    key: Sort['key'],
  ): Pick<Column<SuspectIp>, 'header' | 'headerProps'> => {
    const isActive = sort.key === key;
    const Arrow = sort.descending ? ArrowDown : ArrowUp;
    const order = sort.descending ? 'descending' : 'ascending';
    return {
      header: (
        <Link
          as="button"
          onClick={() =>
            setSort({ key, descending: isActive ? !sort.descending : true })
          }
        >
          {label} {isActive && <Arrow size={12} />}
        </Link>
      ),
      headerProps: { 'aria-sort': isActive ? order : 'none' },
    };
  };

  const columns: Array<Column<SuspectIp>> = [
    {
      ...sortable('Risk', 'risk'),
      cell: (row) => (
        <LevelBadge
          row={row}
          data-needs-ban={needsBan(row, report) ? '' : undefined}
        />
      ),
    },
    {
      header: 'IP',
      // The click bubbles to the row, which opens the details.
      cell: (row) => (
        <HStack>
          {row.code && <Flag code={row.code} />}
          <Link as="button" variant="underline">
            <HighlightText query={words.length ? words : ''}>
              {row.ip}
            </HighlightText>
          </Link>
        </HStack>
      ),
    },
    {
      header: 'Reasons',
      cell: (row) => <ReasonCell row={row} words={words} />,
      cellProps: { minWidth: '64' },
    },
    {
      ...sortable('Requests', 'requests'),
      cell: (row) => (
        <HStack>
          {SITE_KEYS.filter((site) => row.requests[site]).map((site) => (
            <Fragment key={site}>
              <SiteBadge site={site} />
              {formatNumber(row.requests[site] ?? 0)}
            </Fragment>
          ))}
        </HStack>
      ),
      cellProps: { whiteSpace: 'nowrap' },
    },
    {
      ...sortable('Last seen', 'last'),
      cell: (row) => formatDateTime(row.last),
      cellProps: { whiteSpace: 'nowrap' },
    },
    {
      header: <BanHeader />,
      align: 'center',
      cell: (row) => <BanStatus row={row} report={report} />,
    },
  ];

  return (
    <Card
      title="Suspicious IPs"
      description="A high score means the IP is probing, not that it got in. A red edge means: ban it or not? Click a row for details."
    >
      <Stack gap={4}>
        <Filters
          filters={FILTERS}
          values={filters}
          defaults={FILTER_DEFAULTS}
          searchPlaceholder="Search IP, country, URL, browser… e.g. /.env, netherlands, 91.92"
          onApply={(values) => setFilters({ ...values, page: 1 })}
        />
        <DataTable
          css={TABLE_CSS}
          columns={columns}
          currentData={paginateData(rows, filters.page, PAGE_SIZE)}
          totalCount={rows.length}
          page={filters.page}
          pageSize={PAGE_SIZE}
          rowId={(row) => row.ip}
          empty={{ title: 'No matching IPs', icon: <ShieldCheck /> }}
          onPageChange={({ page }) => setFilters({ page })}
          onRowClick={(row) => onOpen(row.ip)}
        />
      </Stack>
    </Card>
  );
};
