import { useTranslations } from 'next-intl';
import { Button, Skeleton, Span, Stack } from '@chakra-ui/react';
import { CalendarSearch } from 'lucide-react';

import { Card } from '@/components/ui/card';
import type {
  AbsenceReason,
  MatchesRateRecord,
  PeriodSummary as Summary,
  PlayerSessionSummary,
} from '@/types/analytics';

import AbsenceReasonsBreakdown from './AbsenceReasonsBreakdown';
import AnalyticsLayout from './AnalyticsLayout';
import MatchesRate from './MatchesRate';
import PeriodSummary from './PeriodSummary';
import PlayerAttendanceRanking from './PlayerAttendanceRanking';

/* Each fallback hides the real card, filled with a sample, to keep its size. */

const SAMPLE_SUMMARY: Summary = {
  absence_rate: { current: 19, previous: 22 },
  win_rate: { current: 62, previous: 55 },
};

const SAMPLE_RECORDS: Array<MatchesRateRecord> = [
  { outcome: 'win', league: 9, friendly: 7 },
  { outcome: 'draw', league: 0, friendly: 0 },
  { outcome: 'lose', league: 6, friendly: 4 },
];

const samplePlayer = (rate: number) => ({
  player_name: 'Trần Minh Khang',
  attended: 21,
  total_sessions: 24,
  attendance_rate: rate,
});

const SAMPLE_RANKING: PlayerSessionSummary = {
  top_performers: [samplePlayer(96), samplePlayer(92), samplePlayer(88)],
  need_attention: [samplePlayer(42), samplePlayer(38), samplePlayer(25)],
};

const SAMPLE_REASONS: Array<AbsenceReason> = [
  'Travel',
  'Injury',
  'Exams',
  'Work',
  'Family matters',
].map((name, index) => ({ name, count: 37 - index * 3, percentage: 20 }));

export function PeriodSummaryFallback() {
  return (
    <Skeleton height="full">
      <PeriodSummary summary={SAMPLE_SUMMARY} />
    </Skeleton>
  );
}

export function AttendanceTrendFallback() {
  const t = useTranslations('dashboard.attendanceTrend');

  return (
    <Skeleton height="full">
      <Card
        height="full"
        title={t('title')}
        description={t.rich('summary', {
          rate: 81.2,
          absences: 17,
          attendance: (chunks) => <Span>{chunks}</Span>,
          absent: (chunks) => <Span>{chunks}</Span>,
        })}
      >
        <Stack aspectRatio="landscape" maxHeight="sm" width="full" />
      </Card>
    </Skeleton>
  );
}

export function MatchesRateFallback() {
  return (
    <Skeleton height="full">
      <MatchesRate records={SAMPLE_RECORDS} />
    </Skeleton>
  );
}

export function RankingFallback() {
  return (
    <Skeleton height="full">
      <PlayerAttendanceRanking records={SAMPLE_RANKING} />
    </Skeleton>
  );
}

export function AbsenceReasonsFallback() {
  return (
    <Skeleton height="full">
      <AbsenceReasonsBreakdown reasons={SAMPLE_REASONS} />
    </Skeleton>
  );
}

export function DateFilterFallback() {
  const tComponents = useTranslations('components');

  return (
    <Skeleton>
      <Button variant="outline" fontWeight="normal" whiteSpace="nowrap">
        <CalendarSearch size={16} />
        <Span>{tComponents('datePicker.presets.this_year')}</Span>
      </Button>
    </Skeleton>
  );
}

export function AnalyticsFallback() {
  return (
    <AnalyticsLayout
      filter={<DateFilterFallback />}
      summary={<PeriodSummaryFallback />}
      matches={<MatchesRateFallback />}
      trend={<AttendanceTrendFallback />}
      ranking={<RankingFallback />}
      reasons={<AbsenceReasonsFallback />}
    />
  );
}
