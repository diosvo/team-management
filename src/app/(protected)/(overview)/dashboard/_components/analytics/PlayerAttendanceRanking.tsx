import { useTranslations } from 'next-intl';
import { HStack, Span, Text, VStack } from '@chakra-ui/react';
import { BetweenVerticalEnd, TrendingDown, TrendingUp } from 'lucide-react';

import { colorRank } from '@/utils/helper';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { PlayerSessionSummary, PlayerStats } from '@/types/analytics';

function PlayerRank({
  rank,
  player,
  sessions,
}: {
  rank: number;
  player: PlayerStats;
  sessions: string;
}) {
  return (
    <HStack>
      <Text textStyle="secondary" color="fg.muted">
        {rank}.
      </Text>
      <Text textStyle="secondary" minWidth={0} truncate>
        {player.player_name}
      </Text>
      <Text
        textStyle="caption"
        color="fg.muted"
        marginLeft="auto"
        marginRight={4}
        flexShrink={0}
      >
        {sessions}
      </Text>
      <Text
        textStyle="secondary"
        fontVariantNumeric="tabular-nums"
        color={colorRank(player.attendance_rate)}
      >
        {player.attendance_rate}%
      </Text>
    </HStack>
  );
}

export default function PlayerAttendanceRanking({
  records,
}: {
  records: PlayerSessionSummary;
}) {
  const t = useTranslations('dashboard.attendanceRanking');

  const section = [
    {
      title: t('stars'),
      color: 'green.600',
      icon: TrendingUp,
      data: records.top_performers,
    },
    {
      title: t('needBoost'),
      color: 'red.600',
      icon: TrendingDown,
      data: records.need_attention,
    },
  ];

  return (
    <Card height="full" title={t('title')} description={t('description')}>
      {!records.top_performers.length && !records.need_attention.length ? (
        <EmptyState icon={<BetweenVerticalEnd />} title={t('empty')} />
      ) : (
        section.map(
          ({ title, color, icon: Icon, data }, index) =>
            data.length > 0 && (
              <VStack key={index} alignItems="stretch" marginBottom={4}>
                <HStack color={color}>
                  <Icon size={16} />
                  <Span fontSize="sm" fontWeight="medium">
                    {title}
                  </Span>
                </HStack>

                {data.map((player, index) => (
                  <PlayerRank
                    key={index}
                    rank={index + 1}
                    player={player}
                    sessions={t('sessions', { count: player.attended })}
                  />
                ))}
              </VStack>
            ),
        )
      )}
    </Card>
  );
}
