import { useTranslations } from 'next-intl';
import { HStack, Span, Text } from '@chakra-ui/react';

import { formatDate } from '@/utils/datetime';
import { formatResult } from '@/utils/progression';

import { Card } from '@/components/ui/card';
import { useUnitLabel } from '@/i18n/enums';
import type { PlayerTypeProgression } from '@/types/periodic-testing';

import LazyProgressionChart from './LazyProgressionChart';

import {
  BandBadge,
  ChangeText,
  StatusBadge,
} from '../../_components/ProgressBadges';

export default function TypeProgressionCard({
  progression,
}: {
  progression: PlayerTypeProgression;
}) {
  const t = useTranslations('periodicTesting.playerProgression');
  const unitLabel = useUnitLabel();
  const { type, baseline, latest, best, change, count, status, band } =
    progression;
  const unit = unitLabel(type.unit);

  return (
    <Card
      title={
        <>
          {type.name}
          <Span fontSize="xs" color="GrayText" marginLeft={1}>
            {t('direction', {
              direction: type.higher_is_better ? 'higher' : 'lower',
            })}
          </Span>
        </>
      }
      action={
        <HStack>
          <StatusBadge status={status} />
          <BandBadge band={band} />
        </HStack>
      }
      description={
        <>
          {formatResult(baseline.result, unit)} →{' '}
          {formatResult(latest.result, unit)} (
          <ChangeText change={change} count={count} />{' '}
          {t('since', { date: formatDate(baseline.date) })})
        </>
      }
    >
      <LazyProgressionChart progression={progression} />
      <Text fontSize="sm" color="GrayText" marginTop={2}>
        {t('best', {
          result: formatResult(best.result, unit),
          date: formatDate(best.date),
        })}
        {' · '}
        {t('testCount', { count })}
      </Text>
    </Card>
  );
}
