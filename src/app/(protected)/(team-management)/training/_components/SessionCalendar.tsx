'use client';

import { useMemo, useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Box,
  Button,
  chakra,
  Grid,
  HStack,
  IconButton,
  Span,
  Stack,
  Text,
  VStack,
} from '@chakra-ui/react';
import { addDays, addWeeks, isToday, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight, Send } from 'lucide-react';

import { formatDay, thisWeek, toIsoDay } from '@/utils/datetime';
import { SessionStatus } from '@/utils/enum';
import { getColor } from '@/utils/helper';

import { useTrainingFilters } from '@/lib/nuqs';
import { shortTime, worstSeverity } from '@/lib/schedule';
import { fromSession } from '@/lib/schedule-notice';

import { updateSessionDetails } from '@/actions/training-session';
import { LocationLink } from '@/components/common/LocationSelection';
import { offerShare } from '@/components/schedule/ShareSchedule';
import { Status } from '@/components/ui/status';
import { toaster } from '@/components/ui/toaster';
import usePermissions from '@/hooks/use-permissions';
import { enumLabel } from '@/i18n/enums';
import type { TrainingSessionWithDetails } from '@/types/training-session';

import { SEVERITY_META } from './ConflictBadge';
import { PublishSessions } from './PublishSessions';
import SchedulePanel from './SchedulePanel';
import { UpsertSession } from './UpsertSession';

import useSessionSearch from '../_helpers/use-session-search';

const DRAG_TYPE = 'application/x-session-id';

const isMovable = ({ status }: TrainingSessionWithDetails) =>
  status === SessionStatus.DRAFT || status === SessionStatus.SCHEDULED;

function SessionItem({
  session,
  selected,
  draggable,
  onSelect,
}: {
  session: TrainingSessionWithDetails;
  selected: boolean;
  draggable: boolean;
  onSelect: () => void;
}) {
  const te = useTranslations('enums');
  const t = useTranslations('training');
  const severity = worstSeverity(session.conflicts);
  // Info alone (a draft) is not worth flagging.
  const flag =
    severity && severity !== 'info'
      ? {
          ...SEVERITY_META[severity],
          label: t(`conflicts.severity.${severity}`),
        }
      : null;
  const cancelled = session.status === SessionStatus.CANCELLED;
  const time = `${shortTime(session.start_time)} - ${shortTime(session.end_time)}`;
  const type = enumLabel(te, 'sessionType', session.type);
  const status = enumLabel(te, 'sessionStatus', session.status);

  // Spell out the status color for hover and screen readers; holds the map link
  return (
    <HStack
      as="article"
      gap={1.5}
      alignItems="flex-start"
      marginInline={-1}
      paddingInline={1}
      paddingBlock={0.5}
      borderRadius="l1"
      textStyle="xs"
      cursor={draggable ? 'grab' : 'pointer'}
      bg={selected ? 'blue.subtle' : undefined}
      _hover={{ bg: selected ? 'blue.subtle' : 'bg.muted' }}
      opacity={cancelled ? 0.6 : 1}
      title={`${time}, ${status}`}
      draggable={draggable}
      onClick={onSelect}
      onDragStart={(e: React.DragEvent) => {
        e.dataTransfer.setData(DRAG_TYPE, session.session_id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <Status
        size="sm"
        height="1lh"
        colorPalette={getColor(session.status)}
        aria-hidden
      />
      <Stack gap={0} flex={1} minWidth={0} alignItems="flex-start">
        {/* Clicks bubble to the row; this is the keyboard target. */}
        <chakra.button
          type="button"
          cursor="inherit"
          maxWidth="full"
          textAlign="start"
          truncate
          fontVariantNumeric="tabular-nums"
          textDecoration={cancelled ? 'line-through' : undefined}
          aria-pressed={selected}
          aria-label={[time, type, status, flag?.label]
            .filter(Boolean)
            .join(', ')}
        >
          {shortTime(session.start_time)}{' '}
          <Span fontWeight="medium">{type}</Span>
        </chakra.button>
        {session.location ? (
          // A native link drag would carry the URL instead of the session.
          <LocationLink
            name={session.location.name}
            color="fg.muted"
            maxWidth="full"
            draggable={false}
          >
            <Span truncate>{session.location.name}</Span>
          </LocationLink>
        ) : (
          <Text color="fg.muted">{t('panel.noVenue')}</Text>
        )}
      </Stack>
      {flag && (
        <Span
          display="inline-flex"
          alignItems="center"
          height="1lh"
          flexShrink={0}
          color={`${flag.color}.fg`}
          title={flag.label}
        >
          <flag.icon size={12} aria-hidden />
        </Span>
      )}
    </HStack>
  );
}

/** Week calendar (the week of `from`) with drag-and-drop and the conflict panel. */
export default function SessionCalendar({
  sessions: allSessions,
  weekStart,
}: {
  sessions: Array<TrainingSessionWithDetails>;
  weekStart: string;
}) {
  const t = useTranslations('training.calendar');
  const te = useTranslations('enums');
  const locale = useLocale();
  const { can } = usePermissions();
  const canEdit = can('training', 'edit');
  const [{ q }, setSearchParams] = useTrainingFilters();
  const matches = useSessionSearch(q);
  const sessions = useMemo(
    () => allSessions.filter(matches),
    [allSessions, matches],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const monday = parseISO(weekStart);
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) =>
        toIsoDay(addDays(parseISO(weekStart), index)),
      ),
    [weekStart],
  );
  const byDay = useMemo(() => {
    const map = new Map<string, Array<TrainingSessionWithDetails>>();
    for (const session of sessions) {
      map.set(session.date, [...(map.get(session.date) ?? []), session]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return map;
  }, [sessions]);

  const selected = sessions.find(({ session_id }) => session_id === selectedId);
  const drafts = sessions.filter(
    ({ status }) => status === SessionStatus.DRAFT,
  );

  // Key to the dots: only the statuses this week uses, in lifecycle order.
  const statuses = Object.values(SessionStatus).filter((value) =>
    sessions.some(({ status }) => status === value),
  );

  const goToWeek = (date: Date) => {
    setSelectedId(null);
    setSearchParams({ ...thisWeek(date), page: 1 });
  };

  const moveTo = (session_id: string, date: string) => {
    const session = sessions.find((s) => s.session_id === session_id);
    if (!session || session.date === date) return;

    const id = toaster.create({ type: 'loading', title: t('moving') });
    startTransition(async () => {
      const { success, message } = await updateSessionDetails(session_id, {
        date,
      });
      toaster.update(id, {
        type: success ? 'success' : 'error',
        title: message,
      });

      if (!success) return;
      const before = { ...fromSession(session), status: session.status };
      offerShare(before, { ...before, date });
    });
  };

  return (
    <>
      <HStack flexWrap="wrap" columnGap={4} rowGap={3}>
        {statuses.length > 0 && (
          <HStack
            as="ul"
            listStyleType="none"
            gap={4}
            flexWrap="wrap"
            textStyle="xs"
            color="fg.muted"
            aria-label={t('statusLegend')}
          >
            {statuses.map((status) => (
              <li key={status}>
                <Status size="sm" colorPalette={getColor(status)}>
                  {enumLabel(te, 'sessionStatus', status)}
                </Status>
              </li>
            ))}
          </HStack>
        )}
        <HStack
          flexWrap="wrap"
          columnGap={3}
          justifyContent={{ md: 'flex-end' }}
          marginInlineStart={{ md: 'auto' }}
        >
          <Text fontWeight="medium">
            {formatDay(monday, 'd MMM', locale)} -{' '}
            {formatDay(addDays(monday, 6), 'd MMM yyyy', locale)}
          </Text>
          <HStack>
            <IconButton
              size="sm"
              variant="outline"
              aria-label={t('previousWeek')}
              onClick={() => goToWeek(addWeeks(monday, -1))}
            >
              <ChevronLeft />
            </IconButton>
            <Button
              size="sm"
              variant="outline"
              onClick={() => goToWeek(new Date())}
            >
              {t('thisWeek')}
            </Button>
            <IconButton
              size="sm"
              variant="outline"
              aria-label={t('nextWeek')}
              onClick={() => goToWeek(addWeeks(monday, 1))}
            >
              <ChevronRight />
            </IconButton>
          </HStack>
          {canEdit && drafts.length > 0 && (
            <Button
              size="sm"
              onClick={() =>
                PublishSessions.open('publish-sessions', { sessions: drafts })
              }
            >
              <Send />
              {t('publishWeek', { count: drafts.length })}
            </Button>
          )}
        </HStack>
      </HStack>

      <Grid
        templateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 17rem' }}
        gap={4}
        alignItems="start"
        aria-busy={isPending}
      >
        <Grid
          templateColumns={{
            base: '1fr',
            sm: 'repeat(2, 1fr)',
            md: 'repeat(7, minmax(0, 1fr))',
          }}
          gap={2}
        >
          {days.map((day) => {
            const list = byDay.get(day) ?? [];
            const date = parseISO(day);
            const today = isToday(date);
            return (
              <VStack
                key={day}
                as="section"
                aria-label={formatDay(date, 'EEEE d MMMM', locale)}
                alignItems="stretch"
                minHeight={{ md: 48 }}
                padding={1.5}
                borderWidth={1}
                borderRadius="l2"
                borderStyle={dropTarget === day ? 'dashed' : 'solid'}
                borderColor={
                  dropTarget === day || today ? 'blue.solid' : 'border'
                }
                bg={dropTarget === day ? 'blue.subtle' : undefined}
                onDragOver={(e) => {
                  if (!canEdit || !e.dataTransfer.types.includes(DRAG_TYPE)) {
                    return;
                  }
                  e.preventDefault();
                  setDropTarget(day);
                }}
                onDragLeave={(e) => {
                  // Moving onto a session inside the day is not leaving it.
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTarget(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTarget(null);
                  moveTo(e.dataTransfer.getData(DRAG_TYPE), day);
                }}
              >
                <Stack
                  gap={0}
                  textAlign="center"
                  color={today ? 'blue.fg' : undefined}
                  aria-current={today ? 'date' : undefined}
                >
                  <Text textStyle="sm" fontWeight="medium" truncate>
                    {formatDay(date, undefined, locale)}
                  </Text>
                  <Text
                    textStyle="xs"
                    color={today ? undefined : 'fg.muted'}
                    fontVariantNumeric="tabular-nums"
                  >
                    {formatDay(date, 'd/M', locale)}
                  </Text>
                </Stack>
                {list.length === 0 ? (
                  <Span textStyle="xs" color="fg.subtle">
                    {t('noSessions')}
                  </Span>
                ) : (
                  list.map((session) => (
                    <SessionItem
                      key={session.session_id}
                      session={session}
                      selected={session.session_id === selectedId}
                      draggable={canEdit && isMovable(session)}
                      onSelect={() => setSelectedId(session.session_id)}
                    />
                  ))
                )}
              </VStack>
            );
          })}
        </Grid>
        <Box position={{ lg: 'sticky' }} top={{ lg: 4 }}>
          <SchedulePanel
            sessions={sessions}
            selected={selected}
            onSelect={setSelectedId}
          />
        </Box>
      </Grid>
      <UpsertSession.Viewport />
      <PublishSessions.Viewport />
    </>
  );
}
