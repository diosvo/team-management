import { useLocale, useTranslations } from 'next-intl';
import { Badge, HStack, Span, Text, VStack } from '@chakra-ui/react';
import { isToday, parseISO } from 'date-fns';
import { DoorOpen } from 'lucide-react';

import {
  DAY_OF_MONTH_FORMAT,
  MONTH_DAY_FORMAT,
  SHORT_DAY_FORMAT,
} from '@/utils/constants';
import { formatDay } from '@/utils/datetime';
import { AttendanceStatus, MatchType } from '@/utils/enum';
import { getColor } from '@/utils/helper';

import { shortTime } from '@/lib/schedule';

import { enumLabel } from '@/i18n/enums';
import type { UpcomingEvent } from '@/types/analytics';

import EventPlace from './EventPlace';

const DATE_STYLES = {
  fontSize: 'xl',
  fontWeight: 'semibold',
  fontVariantNumeric: 'tabular-nums',
} as const;

const timeRange = ({ time, end_time }: UpcomingEvent) =>
  [time, end_time]
    .filter((value) => value != null)
    .map(shortTime)
    .join(' → ');

function TypeBadge({ event }: { event: UpcomingEvent }) {
  const tEnums = useTranslations('enums');

  if (event.kind === 'session') {
    return (
      <Badge borderRadius="full" colorPalette={getColor(event.type)}>
        {enumLabel(tEnums, 'sessionType', event.type)}
      </Badge>
    );
  }

  return (
    <Badge borderRadius="full" variant="outline">
      {event.league ?? enumLabel(tEnums, 'matchType', MatchType.FRIENDLY)}
    </Badge>
  );
}

function AbsenceNote({ reason }: { reason: string | null }) {
  const tEnums = useTranslations('enums');

  return (
    <HStack flexWrap="wrap">
      <Badge
        borderRadius="full"
        colorPalette={getColor(AttendanceStatus.ABSENT)}
      >
        <DoorOpen size={12} />
        {enumLabel(tEnums, 'attendanceStatus', AttendanceStatus.ABSENT)}
      </Badge>
      {reason && (
        <Span textStyle="caption" color="fg.muted">
          {reason}
        </Span>
      )}
    </HStack>
  );
}

/** One event: the date sits beside the details, or among them on desktop. */
export default function ComingUpEvent({ event }: { event: UpcomingEvent }) {
  const t = useTranslations('dashboard.comingUp');
  const locale = useLocale();

  const date = parseISO(event.date);
  const weekday = formatDay(date, SHORT_DAY_FORMAT, locale);
  const time = timeRange(event);

  return (
    <HStack
      as="li"
      alignItems="start"
      paddingBlock={{ base: 3, lg: 0 }}
      paddingInline={{ base: 0, lg: 4 }}
      minWidth={0}
      _first={{ paddingStart: 0 }}
      _last={{ paddingEnd: 0 }}
    >
      <VStack hideFrom="lg" gap={0} width={11} flexShrink={0}>
        <Span textStyle="caption" color="fg.muted">
          {weekday}
        </Span>
        <Span {...DATE_STYLES}>
          {formatDay(date, DAY_OF_MONTH_FORMAT, locale)}
        </Span>
      </VStack>
      <VStack alignSelf="stretch" alignItems="start" flex={1} minWidth={0}>
        <HStack flexWrap="wrap">
          <TypeBadge event={event} />
          {isToday(date) && (
            <Badge borderRadius="full" colorPalette="red">
              {t('today')}
            </Badge>
          )}
          <Span hideFrom="lg" textStyle="caption" color="fg.muted">
            {time}
          </Span>
        </HStack>
        <HStack hideBelow="lg" alignItems="baseline">
          <Span {...DATE_STYLES}>
            {formatDay(date, MONTH_DAY_FORMAT, locale)}
          </Span>
          <Span textStyle="caption" color="fg.muted">
            {weekday}, {time}
          </Span>
        </HStack>
        {event.title && (
          <Text textStyle="secondary">
            {t.rich('versus', {
              name: event.title,
              team: (chunks) => <Span fontWeight="medium">{chunks}</Span>,
            })}
          </Text>
        )}
        {event.absence && <AbsenceNote reason={event.absence.reason} />}
        <EventPlace name={event.location} size="caption" marginTop="auto" />
      </VStack>
    </HStack>
  );
}
