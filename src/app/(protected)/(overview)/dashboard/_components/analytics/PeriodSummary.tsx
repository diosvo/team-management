import { useTranslations } from 'next-intl';
import { Badge, Card, HStack, Stack, Stat } from '@chakra-ui/react';
import { round } from 'es-toolkit';

import type { PeriodRate, PeriodSummary as Summary } from '@/types/analytics';

function ChangeBadge({
  change,
  improved,
}: {
  change: number;
  improved: boolean;
}) {
  const Indicator = change > 0 ? Stat.UpIndicator : Stat.DownIndicator;

  return (
    <Badge
      borderRadius="full"
      colorPalette={improved ? 'green' : 'red'}
      gap={0}
    >
      <Indicator color="inherit" />
      {Math.abs(change)}%
    </Badge>
  );
}

/** The change since the previous window; nothing if either has no data. */
function Comparison({
  rate: { current, previous },
  lowerIsBetter,
}: {
  rate: PeriodRate;
  lowerIsBetter: boolean;
}) {
  const t = useTranslations('dashboard.periodSummary');
  if (current == null || previous == null) return null;

  const change = round(current - previous, 1);

  return (
    <HStack flexWrap="wrap">
      {change !== 0 && (
        <ChangeBadge change={change} improved={change < 0 === lowerIsBetter} />
      )}
      <Stat.HelpText>{t('vsPrevious', { rate: previous })}</Stat.HelpText>
    </HStack>
  );
}

function RateStat({
  label,
  rate,
  lowerIsBetter = false,
}: {
  label: string;
  rate: PeriodRate;
  lowerIsBetter?: boolean;
}) {
  const t = useTranslations('dashboard.periodSummary');

  return (
    <Stat.Root flex={1} justifyContent="center" padding={4}>
      <Stat.Label>{label}</Stat.Label>
      <Stat.ValueText>
        {rate.current == null ? t('noData') : `${rate.current}%`}
      </Stat.ValueText>
      <Comparison rate={rate} lowerIsBetter={lowerIsBetter} />
    </Stat.Root>
  );
}

export default function PeriodSummary({ summary }: { summary: Summary }) {
  const t = useTranslations('dashboard.periodSummary');

  return (
    <Card.Root size="sm" height="full" aria-label={t('title')}>
      <Stack
        direction={{ base: 'row', lg: 'column' }}
        height="full"
        gap={0}
        css={{
          '& > :not(:first-of-type)': {
            borderColor: 'border',
            borderStartWidth: { base: 1, lg: 0 },
            borderTopWidth: { base: 0, lg: 1 },
          },
        }}
      >
        <RateStat
          lowerIsBetter
          label={t('absenceRate')}
          rate={summary.absence_rate}
        />
        <RateStat label={t('winRate')} rate={summary.win_rate} />
      </Stack>
    </Card.Root>
  );
}
