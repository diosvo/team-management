'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Badge, HStack, Span } from '@chakra-ui/react';
import { ClipboardList } from 'lucide-react';

import { formatDate } from '@/utils/datetime';
import { MatchStatus } from '@/utils/enum';
import { buildPredicate } from '@/utils/filters';
import { getColor } from '@/utils/helper';

import { useMatchFilters } from '@/lib/nuqs';

import { removeMatch } from '@/actions/match';
import AppLink from '@/components/AppLink';
import { LocationLink } from '@/components/common/LocationSelection';
import DataTable, { type Column, RowAction } from '@/components/DataTable';
import HighlightText from '@/components/HighlightText';
import Weekday from '@/components/Weekday';
import usePermissions from '@/hooks/use-permissions';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';
import type { MatchWithTeams } from '@/types/match';

import { UpsertMatch } from './UpsertMatch';

export default function MatchTable({
  matches,
}: {
  matches: Array<MatchWithTeams>;
}) {
  const t = useTranslations('matches.table');
  const tc = useTranslations('common');
  const te = useTranslations('enums');
  const { can, isGuest } = usePermissions();
  const [{ q, page }, setSearchParams] = useMatchFilters();

  const predicate = useMemo(
    () =>
      buildPredicate<MatchWithTeams>({
        search: { query: q, fields: [({ away_team }) => away_team.name] },
      }),
    [q],
  );
  const {
    items,
    currentData,
    selection,
    setSelection,
    totalCount,
    isPending,
    removeSelected,
  } = useTableState(matches, predicate, page);

  const columns: Array<Column<MatchWithTeams>> = [
    {
      header: t('opponent'),
      cell: (item) => (
        <HighlightText query={q}>{item.away_team.name}</HighlightText>
      ),
    },
    {
      header: t('league'),
      cell: ({ league }) =>
        league ? (
          <AppLink
            external
            colorPalette="pink"
            href={`/leagues?q=${encodeURIComponent(league.name)}`}
          >
            {league.name}
          </AppLink>
        ) : (
          '-'
        ),
    },
    {
      header: tc('status'),
      cell: (item) => (
        <Badge
          variant="surface"
          borderRadius="full"
          colorPalette={getColor(item.status)}
        >
          {enumLabel(te, 'matchStatus', item.status)}
        </Badge>
      ),
    },
    {
      header: t('result'),
      cell: (item) =>
        item.result ? (
          <Badge
            variant="surface"
            borderRadius="full"
            colorPalette={getColor(item.result)}
          >
            {enumLabel(te, 'matchResult', item.result)}
          </Badge>
        ) : (
          '-'
        ),
    },
    {
      header: t('score'),
      cell: (item) =>
        item.status === MatchStatus.COMPLETED
          ? `${item.home_team_score} - ${item.away_team_score}`
          : '-',
    },

    {
      header: t('location'),
      cell: (item) => <LocationLink name={item.location?.name} />,
    },
    {
      header: tc('date'),
      cell: (item) => (
        <HStack fontSize="sm" fontVariantNumeric="tabular-nums">
          <Span>{formatDate(item.date)}</Span>
          <Weekday date={item.date} />
          <Span color="gray.400">&bull;</Span>
          <Span>{item.time}</Span>
        </HStack>
      ),
    },
    // Editors get a quick box-score link for completed matches.
    ...(can('matches', 'edit')
      ? [
          {
            header: t('boxScore'),
            align: 'center',
            cell: (item) =>
              item.status === MatchStatus.COMPLETED && (
                <RowAction
                  label={t('recordBoxScore')}
                  icon={ClipboardList}
                  href={{
                    pathname: '/matches/stats',
                    query: { match: item.match_id },
                  }}
                />
              ),
          } satisfies Column<MatchWithTeams>,
        ]
      : []),
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rowId={(item) => item.match_id}
        currentData={currentData}
        totalCount={totalCount}
        page={page}
        onPageChange={setSearchParams}
        empty={{ title: t('empty') }}
        onRowClick={
          isGuest
            ? undefined
            : (item) =>
                UpsertMatch.open('update-match', {
                  action: 'Update',
                  item: { ...item, away_team: item.away_team.team_id },
                })
        }
        selection={{
          canSelect: can('matches', 'delete'),
          items,
          selection,
          setSelection,
          disabled: isPending,
          onDelete: () => removeSelected(removeMatch, 'match'),
        }}
      />
      <UpsertMatch.Viewport />
    </>
  );
}
