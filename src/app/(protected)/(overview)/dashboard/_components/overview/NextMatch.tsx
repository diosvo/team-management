import { useLocale, useTranslations } from 'next-intl';
import { Badge, Box, HStack, Text, VStack } from '@chakra-ui/react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { CircleOff } from 'lucide-react';

import {
  DAY_OF_MONTH_FORMAT,
  EVENT_DATETIME_FORMAT,
  LONG_DATE_FORMAT,
  SHORT_DAY_FORMAT,
  SHORT_MONTH_FORMAT,
} from '@/utils/constants';
import { formatDay } from '@/utils/datetime';
import { MatchType } from '@/utils/enum';

import AppLink from '@/components/AppLink';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { enumLabel } from '@/i18n/enums';
import type { UpcomingMatch } from '@/types/analytics';

import EventPlace from './EventPlace';

function DateTile({ date }: { date: string }) {
  const locale = useLocale();

  return (
    <VStack
      role="img"
      aria-label={formatDay(date, LONG_DATE_FORMAT, locale)}
      gap={0}
      width={16}
      flexShrink={0}
      borderWidth={1}
      borderColor="primary"
      borderRadius="md"
      overflow="hidden"
      textAlign="center"
    >
      <Box
        aria-hidden
        width="full"
        paddingBlock={1}
        backgroundColor="primary"
        color="white"
        textStyle="secondary"
        fontWeight="semibold"
      >
        {formatDay(date, SHORT_DAY_FORMAT, locale)}
      </Box>
      <VStack aria-hidden flex={1} justifyContent="center">
        <Text
          fontSize={{ base: '3xl', md: '4xl' }}
          fontWeight="semibold"
          lineHeight={1}
          fontVariantNumeric="tabular-nums"
        >
          {formatDay(date, DAY_OF_MONTH_FORMAT)}
        </Text>
        <Text textStyle="caption" color="fg.muted">
          {formatDay(date, SHORT_MONTH_FORMAT, locale)}
        </Text>
      </VStack>
    </VStack>
  );
}

function MatchDetails({ match }: { match: UpcomingMatch }) {
  const t = useTranslations('dashboard.nextMatch');
  const tEnums = useTranslations('enums');
  const locale = useLocale();

  const daysLeft = differenceInCalendarDays(parseISO(match.date), new Date());

  return (
    <VStack alignItems="start" flex={1} minWidth={0}>
      <HStack flexWrap="wrap">
        <Badge borderRadius="full" variant="subtle">
          {match.league?.name ??
            enumLabel(tEnums, 'matchType', MatchType.FRIENDLY)}
        </Badge>
        <Badge
          borderRadius="full"
          colorPalette={daysLeft === 0 ? 'red' : 'orange'}
        >
          {t('inDays', { count: daysLeft })}
        </Badge>
      </HStack>
      <Text
        as="h3"
        fontSize="lg"
        fontWeight="semibold"
        maxWidth="full"
        truncate
      >
        {t('versus', {
          team: match.away_team?.name ?? t('unknownTeam'),
        })}
      </Text>
      <Text textStyle="secondary" color="fg.muted">
        {formatDay(
          `${match.date}T${match.time}`,
          EVENT_DATETIME_FORMAT,
          locale,
        )}
      </Text>
      <EventPlace name={match.location?.name} />
    </VStack>
  );
}

export default function NextMatch({
  match,
}: {
  match: Nullable<UpcomingMatch>;
}) {
  const t = useTranslations('dashboard.nextMatch');

  return (
    <Card
      height="full"
      title={t('title')}
      action={
        <AppLink href="/matches" textStyle="secondary">
          {t('viewMatches')}
        </AppLink>
      }
    >
      {match ? (
        <HStack alignItems="stretch">
          <DateTile date={match.date} />
          <MatchDetails match={match} />
        </HStack>
      ) : (
        <EmptyState
          size="sm"
          paddingBlock={0}
          marginBlock="auto"
          icon={<CircleOff />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      )}
    </Card>
  );
}
