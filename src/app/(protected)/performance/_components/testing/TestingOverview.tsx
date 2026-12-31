'use client';

import { useTranslations } from 'next-intl';
import {
  Button,
  HStack,
  List,
  SimpleGrid,
  Span,
  Text,
  VStack,
} from '@chakra-ui/react';
import { isNotNil } from 'es-toolkit';
import { FlaskConical } from 'lucide-react';

import { formatDate } from '@/utils/datetime';

import { usePerformanceFilters } from '@/lib/nuqs';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { enumLabel } from '@/i18n/enums';
import type {
  TestingOverview as TestingOverviewData,
  TestTypeProgress,
} from '@/types/performance';

import { TestProgressChart } from '../LazyCharts';

function improvementColor(value: Nullable<number>) {
  if (!value) return undefined;
  return value > 0 ? 'green.fg' : 'red.fg';
}

function ResultRow({
  type,
  active,
  onSelect,
}: {
  type: TestTypeProgress;
  active: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('performance.testing');
  const te = useTranslations('enums');
  const { latest, lower_is_better } = type;

  return (
    <Button
      variant="ghost"
      width="full"
      height="auto"
      paddingInline={2}
      paddingBlock={3}
      justifyContent="space-between"
      gap={3}
      whiteSpace="normal"
      fontWeight="normal"
      backgroundColor={active ? 'bg.muted' : undefined}
      aria-pressed={active}
      onClick={onSelect}
    >
      <VStack alignItems="start" gap={0.5} minWidth={0} textAlign="left">
        <Text fontWeight="semibold">{type.name}</Text>
        <Text fontSize="xs" color="fg.muted">
          {isNotNil(latest.team_avg)
            ? t('teamAvg', { value: latest.team_avg })
            : t('noTeammates')}
          {' · '}
          {t('direction', { direction: lower_is_better ? 'lower' : 'higher' })}
        </Text>
      </VStack>
      <VStack alignItems="end" gap={0.5} flexShrink={0} textAlign="right">
        <HStack alignItems="baseline" gap={1}>
          <Text
            fontSize="lg"
            fontWeight="semibold"
            fontVariantNumeric="tabular-nums"
            color={improvementColor(latest.improvement_pct)}
          >
            {latest.result}
          </Text>
          <Span fontSize="xs" color="fg.muted">
            {enumLabel(te, 'testTypeUnit', type.unit)}
          </Span>
        </HStack>
        {isNotNil(latest.percentile) && (
          <Text
            fontSize="xs"
            color="fg.muted"
            maxWidth={{ base: 28, sm: 'none' }}
          >
            {t('betterThan', { percentile: latest.percentile })}
          </Text>
        )}
      </VStack>
    </Button>
  );
}

export default function TestingOverview({
  data,
  subject,
}: {
  data: TestingOverviewData;
  /** "You" on your own page, otherwise the player's name. */
  subject: string;
}) {
  const t = useTranslations('performance.testing');
  const te = useTranslations('enums');
  const [{ test }, setSearchParams] = usePerformanceFilters();

  const [firstType] = data.types;
  if (!firstType) {
    return (
      <Card title={t('title')}>
        <EmptyState
          icon={<FlaskConical />}
          title={t('emptyTitle')}
          description={t('emptyDescription')}
        />
      </Card>
    );
  }

  const selected = data.types.find(({ name }) => name === test) ?? firstType;

  return (
    <SimpleGrid columns={{ base: 1, lg: 2 }} gap={6}>
      <Card
        title={t('latestTitle')}
        description={
          data.last_tested
            ? t('latestDescription', { date: formatDate(data.last_tested) })
            : undefined
        }
      >
        <List.Root variant="plain">
          {data.types.map((type, index) => (
            <List.Item key={type.type_id} borderTopWidth={index ? 1 : 0}>
              <ResultRow
                type={type}
                active={type.type_id === selected.type_id}
                onSelect={() => setSearchParams({ test: type.name })}
              />
            </List.Item>
          ))}
        </List.Root>
      </Card>

      <Card
        title={t('progressTitle')}
        description={t('progressDescription', {
          name: selected.name,
          unit: enumLabel(te, 'testTypeUnit', selected.unit),
          direction: selected.lower_is_better ? 'lower' : 'higher',
        })}
      >
        <TestProgressChart
          key={selected.type_id}
          type={selected}
          subject={subject}
        />
      </Card>
    </SimpleGrid>
  );
}
