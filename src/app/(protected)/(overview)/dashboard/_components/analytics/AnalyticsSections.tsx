import {
  getAttendanceHistory,
  getAttendanceSummary,
  getMatchesRate,
  getMostAbsenceReasons,
  getPeriodSummary,
} from '@/actions/analytics';
import type { DateRange } from '@/types/common';

import AbsenceReasonsBreakdown from './AbsenceReasonsBreakdown';
import { AttendanceTrend } from './LazyCharts';
import MatchesRate from './MatchesRate';
import PeriodSummary from './PeriodSummary';
import PlayerAttendanceRanking from './PlayerAttendanceRanking';

/** One async component per card, streaming in parallel. */

type SectionProps = { range: DateRange };

export async function PeriodSummarySection({ range }: SectionProps) {
  const summary = await getPeriodSummary(range);
  return <PeriodSummary summary={summary} />;
}

export async function MatchesRateSection({ range }: SectionProps) {
  const records = await getMatchesRate(range);
  return <MatchesRate records={records} />;
}

export async function AttendanceTrendSection({ range }: SectionProps) {
  const records = await getAttendanceHistory(range);
  return <AttendanceTrend records={records} />;
}

export async function PlayerAttendanceRankingSection({ range }: SectionProps) {
  const records = await getAttendanceSummary(range);
  return <PlayerAttendanceRanking records={records} />;
}

export async function AbsenceReasonsBreakdownSection({ range }: SectionProps) {
  const reasons = await getMostAbsenceReasons(range);
  return <AbsenceReasonsBreakdown reasons={reasons} />;
}
