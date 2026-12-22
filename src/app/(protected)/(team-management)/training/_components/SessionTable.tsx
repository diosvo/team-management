'use client';

import NextLink from 'next/link';
import { useTranslations } from 'next-intl';
import {
  Badge,
  Button,
  HStack,
  Link as ChakraLink,
  List,
  Span,
} from '@chakra-ui/react';
import { CirclePile, Send, Share2 } from 'lucide-react';

import { formatDate } from '@/utils/datetime';
import { getColor } from '@/utils/helper';

import { useTrainingFilters } from '@/lib/nuqs';
import { shortTime } from '@/lib/schedule';
import { fromSession, isShareable } from '@/lib/schedule-notice';

import { removeSession } from '@/actions/training-session';
import { LocationLink } from '@/components/common/LocationSelection';
import DataTable, {
  type Column,
  RowActionButton,
} from '@/components/DataTable';
import HighlightText from '@/components/HighlightText';
import { openShare } from '@/components/schedule/ShareSchedule';
import { Tooltip } from '@/components/ui/tooltip';
import Weekday from '@/components/Weekday';
import usePermissions from '@/hooks/use-permissions';
import useTableState from '@/hooks/use-table-state';
import { enumLabel } from '@/i18n/enums';
import type { TrainingSessionWithDetails } from '@/types/training-session';

import ConflictBadge from './ConflictBadge';
import { PublishSessions } from './PublishSessions';
import { UpsertSession } from './UpsertSession';

import useSessionSearch from '../_helpers/use-session-search';

export default function SessionTable({
  sessions,
}: {
  sessions: Array<TrainingSessionWithDetails>;
}) {
  const t = useTranslations('training.table');
  const tc = useTranslations('common');
  const te = useTranslations('enums');
  const tShare = useTranslations('components.shareSchedule');
  const { can } = usePermissions();
  const canEdit = can('training', 'edit');
  const [{ q, page }, setSearchParams] = useTrainingFilters();

  const predicate = useSessionSearch(q);
  const {
    items,
    currentData,
    selection,
    setSelection,
    totalCount,
    isPending,
    removeSelected,
  } = useTableState(sessions, predicate, page);

  const columns: Array<Column<TrainingSessionWithDetails>> = [
    {
      header: tc('date'),
      cell: (item) => (
        <ChakraLink colorPalette="blue" asChild>
          <NextLink
            href={{
              pathname: '/attendance',
              query: { from: item.date, to: item.date },
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <HStack>
              <Span fontVariantNumeric="tabular-nums">
                {formatDate(item.date)}
              </Span>
              <Weekday date={item.date} />
            </HStack>
          </NextLink>
        </ChakraLink>
      ),
    },
    {
      header: tc('time'),
      cell: (item) => (
        <HStack gap={1}>
          <Span>{shortTime(item.start_time)}</Span>
          <Span color="gray.400">&rarr;</Span>
          <Span>{shortTime(item.end_time)}</Span>
        </HStack>
      ),
    },
    {
      header: tc('type'),
      cell: (item) => (
        <Badge variant="subtle" colorPalette={getColor(item.type)}>
          {enumLabel(te, 'sessionType', item.type)}
        </Badge>
      ),
    },
    {
      header: t('location'),
      cell: (item) => (
        <LocationLink name={item.location?.name}>
          <HighlightText query={q}>{item.location?.name ?? '-'}</HighlightText>
        </LocationLink>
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
          {enumLabel(te, 'sessionStatus', item.status)}
        </Badge>
      ),
    },
    ...(canEdit
      ? [
          {
            header: t('checks'),
            cell: (item: TrainingSessionWithDetails) => (
              <ConflictBadge conflicts={item.conflicts} />
            ),
          },
        ]
      : []),
    {
      header: t('presentRate'),
      cell: (item) => (
        <Tooltip
          content={
            <List.Root paddingInline={4}>
              <List.Item>
                {enumLabel(te, 'attendanceStatus', 'on_time')}:{' '}
                {item.analytics.on_time}
              </List.Item>
              <List.Item>
                {enumLabel(te, 'attendanceStatus', 'late')}:{' '}
                {item.analytics.late}
              </List.Item>
            </List.Root>
          }
          interactive
        >
          <Span>{item.analytics.present_rate}%</Span>
        </Tooltip>
      ),
    },
    ...(canEdit
      ? [
          {
            header: tShare('share'),
            cell: (item: TrainingSessionWithDetails) =>
              isShareable(item) && (
                <RowActionButton
                  label={tShare('action')}
                  icon={Share2}
                  onClick={() =>
                    openShare({ kind: 'upcoming', events: [fromSession(item)] })
                  }
                />
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rowId={(item) => item.session_id}
        currentData={currentData}
        totalCount={totalCount}
        page={page}
        onPageChange={setSearchParams}
        empty={{ title: t('empty'), icon: <CirclePile /> }}
        onRowClick={
          canEdit
            ? (item) =>
                UpsertSession.open('update-session', { action: 'Update', item })
            : undefined
        }
        selection={{
          canSelect: can('training', 'delete'),
          items,
          selection,
          setSelection,
          disabled: isPending,
          onDelete: () => removeSelected(removeSession, 'session'),
          actions: (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                PublishSessions.open('publish-sessions', {
                  sessions: items.filter(({ session_id }) =>
                    selection.includes(session_id),
                  ),
                  onPublished: () => setSelection([]),
                })
              }
            >
              <Send />
              {t('publish')}
            </Button>
          ),
        }}
      />
      <UpsertSession.Viewport />
      <PublishSessions.Viewport />
    </>
  );
}
