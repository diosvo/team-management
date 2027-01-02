import { useTranslations } from 'next-intl';
import { Badge, Box, HStack, Span, Text, VStack } from '@chakra-ui/react';
import { ChartColumnBig } from 'lucide-react';

import { MatchType } from '@/utils/enum';

import AppLink from '@/components/AppLink';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { enumLabel } from '@/i18n/enums';
import type { MatchesRateRecord } from '@/types/analytics';

const TYPES = [MatchType.LEAGUE, MatchType.FRIENDLY] as const;

/** In bar order. */
const OUTCOMES = [
  { outcome: 'win', color: 'green.solid', text: 'green.fg' },
  { outcome: 'draw', color: 'gray.solid', text: 'fg.muted' },
  { outcome: 'lose', color: 'red.solid', text: 'red.solid' },
] as const;

function TypeResults({
  type,
  records,
}: {
  type: (typeof TYPES)[number];
  records: Array<MatchesRateRecord>;
}) {
  const t = useTranslations('dashboard.matchesRate');
  const tEnums = useTranslations('enums');

  const results = OUTCOMES.map((item) => ({
    ...item,
    count: records.find(({ outcome }) => outcome === item.outcome)?.[type] ?? 0,
  }));
  const played = results.filter(({ count }) => count > 0);
  // Draws are rare: listed only when there are some
  const listed = results.filter(
    ({ outcome, count }) => outcome !== 'draw' || count > 0,
  );

  return (
    <VStack alignItems="stretch">
      <HStack justifyContent="space-between" flexWrap="wrap">
        <Badge borderRadius="full" variant="outline" colorPalette="gray">
          {enumLabel(tEnums, 'matchType', type)}
        </Badge>
        <Text textStyle="secondary">
          {listed.map(({ outcome, count, text }, index) => (
            <Span key={outcome}>
              {index > 0 && ', '}
              <Span color={text}>{t(outcome, { count })}</Span>
            </Span>
          ))}
        </Text>
      </HStack>
      <HStack
        aria-hidden
        gap={0.5}
        height={2.5}
        borderRadius="sm"
        backgroundColor={played.length === 0 ? 'bg.muted' : undefined}
      >
        {played.map(({ outcome, count, color }) => (
          <Box
            key={outcome}
            flex={count}
            height="full"
            borderRadius="sm"
            backgroundColor={color}
          />
        ))}
      </HStack>
    </VStack>
  );
}

export default function MatchesRate({
  records,
}: {
  records: Array<MatchesRateRecord>;
}) {
  const t = useTranslations('dashboard.matchesRate');
  const isEmpty = records.every(({ league, friendly }) => !league && !friendly);

  return (
    <Card
      height="full"
      title={t('title')}
      description={t('description')}
      action={
        <AppLink href="/matches" textStyle="secondary">
          {t('viewMatches')}
        </AppLink>
      }
    >
      {isEmpty ? (
        <EmptyState icon={<ChartColumnBig />} title={t('empty')} />
      ) : (
        <VStack alignItems="stretch" gap={4}>
          {TYPES.map((type) => (
            <TypeResults key={type} type={type} records={records} />
          ))}
        </VStack>
      )}
    </Card>
  );
}
