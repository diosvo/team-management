import { useTranslations } from 'next-intl';
import { Box, HStack, Progress, VStack } from '@chakra-ui/react';
import { ChartBarDecreasing } from 'lucide-react';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { AbsenceReason } from '@/types/analytics';

/** Colours by rank. */
const REASON_PALETTES = ['red', 'orange', 'yellow', 'purple', 'cyan'] as const;

export default function AbsenceReasonsBreakdown({
  reasons,
}: {
  reasons: Array<AbsenceReason>;
}) {
  const t = useTranslations('dashboard.absenceReasons');
  const max = Math.max(0, ...reasons.map(({ count }) => count));

  return (
    <Card height="full" title={t('title')} description={t('description')}>
      {reasons.length ? (
        <VStack as="ul" alignItems="stretch" listStyleType="none">
          {reasons.map(({ name, count }, index) => {
            const isUnknown = name === 'Unknown';

            return (
              <Box as="li" key={name}>
                <Progress.Root
                  size="sm"
                  value={(count / max) * 100}
                  colorPalette={
                    isUnknown
                      ? 'gray'
                      : REASON_PALETTES[index % REASON_PALETTES.length]
                  }
                >
                  <HStack justifyContent="space-between" marginBottom={1}>
                    <Progress.Label textStyle="secondary" fontWeight="normal">
                      {isUnknown ? t('unknown') : name}
                    </Progress.Label>
                    <Progress.ValueText fontWeight="semibold">
                      {count}
                    </Progress.ValueText>
                  </HStack>
                  <Progress.Track borderRadius="full">
                    <Progress.Range borderRadius="full" bg="colorPalette.300" />
                  </Progress.Track>
                </Progress.Root>
              </Box>
            );
          })}
        </VStack>
      ) : (
        <EmptyState icon={<ChartBarDecreasing />} title={t('empty')} />
      )}
    </Card>
  );
}
