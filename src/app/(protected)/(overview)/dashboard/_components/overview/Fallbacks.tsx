import { Skeleton } from '@chakra-ui/react';

import type {
  OverviewStats,
  UpcomingEvent,
  UpcomingMatch,
} from '@/types/analytics';

import ComingUp from './ComingUp';
import NextMatch from './NextMatch';
import OverviewLayout from './OverviewLayout';
import TeamSummary from './TeamSummary';

/* Each fallback hides the real card, filled with a sample, to keep its size. */

const SAMPLE_MATCH: UpcomingMatch = {
  match_id: 'sample',
  date: '2026-12-12',
  time: '16:00',
  location: { name: 'Nhà thi đấu Phú Thọ' },
  league: { league_id: 'sample', name: 'Autumn Cup' },
  away_team: { name: 'CLB Bóng rổ Quận 3' },
};

const SAMPLE_STATS: OverviewStats = {
  active_players: 15,
  on_leave: 1,
  achievements: 7,
  next_game: 8,
  win_rate: 56.25,
};

const sampleEvent = (index: number): UpcomingEvent => ({
  kind: 'session',
  id: `sample-${index}`,
  type: 'training',
  date: `2026-12-1${index}`,
  time: '20:00',
  end_time: '21:30',
  title: null,
  league: null,
  location: 'Sân Hoa Viên',
  absence: null,
});

export function NextMatchFallback() {
  return (
    <Skeleton height="full">
      <NextMatch match={SAMPLE_MATCH} />
    </Skeleton>
  );
}

export function TeamSummaryFallback() {
  return (
    <Skeleton height="full">
      <TeamSummary stats={SAMPLE_STATS} />
    </Skeleton>
  );
}

export function ComingUpFallback() {
  return (
    <Skeleton>
      <ComingUp events={[1, 2, 3, 4, 5].map(sampleEvent)} />
    </Skeleton>
  );
}

export function OverviewFallback() {
  return (
    <OverviewLayout
      nextMatch={<NextMatchFallback />}
      teamSummary={<TeamSummaryFallback />}
      comingUp={<ComingUpFallback />}
    />
  );
}
