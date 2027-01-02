import { useTranslations } from 'next-intl';
import { Card, HStack, SimpleGrid, Stat } from '@chakra-ui/react';

import { colorRank } from '@/utils/helper';

import type { OverviewStats } from '@/types/analytics';

export default function TeamSummary({ stats }: { stats: OverviewStats }) {
  const t = useTranslations('dashboard.teamSummary');

  const items = [
    {
      label: t('activePlayers'),
      value: stats.active_players,
      helpText:
        stats.on_leave > 0 ? t('onLeave', { count: stats.on_leave }) : null,
    },
    {
      label: t('nextGame'),
      value: stats.next_game ?? t('noGame'),
      helpText:
        stats.next_game == null
          ? null
          : t('daysRemaining', { count: stats.next_game }),
    },
    {
      label: t('winRate'),
      value: `${stats.win_rate}%`,
      color: colorRank(stats.win_rate),
      helpText: t('thisYear'),
    },
    {
      label: t('achievements'),
      value: stats.achievements,
      color: stats.achievements > 0 ? 'green.fg' : 'red.solid',
      helpText: t('achievementsUnit'),
    },
  ];

  return (
    <Card.Root size="sm" height="full" aria-label={t('title')}>
      <SimpleGrid
        columns={2}
        height="full"
        css={{
          '& > *': { borderColor: 'border' },
          '& > :nth-of-type(odd)': { borderEndWidth: 1 },
          '& > :nth-of-type(-n + 2)': { borderBottomWidth: 1 },
        }}
      >
        {items.map(({ label, value, color, helpText }) => (
          <Stat.Root
            key={label}
            flex={1}
            minWidth={0}
            justifyContent="flex-start"
            paddingInline={4}
            paddingBlock={3}
          >
            <Stat.Label>{label}</Stat.Label>
            <HStack alignItems="baseline" minWidth={0}>
              <Stat.ValueText color={color}>{value}</Stat.ValueText>
              {helpText && (
                <Stat.HelpText truncate minWidth={0}>
                  {helpText}
                </Stat.HelpText>
              )}
            </HStack>
          </Stat.Root>
        ))}
      </SimpleGrid>
    </Card.Root>
  );
}
