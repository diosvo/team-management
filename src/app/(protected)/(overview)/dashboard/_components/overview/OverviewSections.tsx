import {
  getComingUp,
  getOverviewStats,
  getUpcomingMatches,
} from '@/actions/analytics';

import ComingUp from './ComingUp';
import NextMatch from './NextMatch';
import TeamSummary from './TeamSummary';

/** One async component per card, streaming in parallel. */

export async function NextMatchSection() {
  const [match] = await getUpcomingMatches();
  return <NextMatch match={match ?? null} />;
}

export async function TeamSummarySection() {
  return <TeamSummary stats={await getOverviewStats()} />;
}

export async function ComingUpSection() {
  return <ComingUp events={await getComingUp()} />;
}
