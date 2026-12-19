import { NextResponse } from 'next/server';

import { ApiGuard, AuditVerb, ReportTrigger, Resource } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import { recordSystemAudit } from '@/lib/audit';
import { getServiceSession } from '@/lib/report';
import { executeSchedule } from '@/lib/report-schedule';
import { requestOrigin } from '@/lib/request';

import { selectDueSchedulesForUpdate } from '@/db/report';

export const maxDuration = 60; // in seconds (Vercel Hobby plan ceiling)

/**
 * Wall-clock budget per tick, under `maxDuration`.
 * - Leftover schedules run next tick.
 */
const TICK_BUDGET_MS = 40_000;

/** Upper bound of schedules claimed per tick (at most two per team). */
const CLAIM_SIZE = 20;

/**
 * Daily 08:00 ICT tick:
 * - Claims schedules past `next_run_at`.
 * - Runs them in turn; the run index prevents duplicate sends.
 */
export const GET = apiRoute(ApiGuard.CRON, async (req) => {
  const request = requestOrigin(req.headers);
  if (!request) {
    return NextResponse.json({ error: 'Missing host header' }, { status: 400 });
  }

  const due = await selectDueSchedulesForUpdate(CLAIM_SIZE);
  if (due.length === 0) {
    return NextResponse.json({ processed: 0, message: 'No schedules due' });
  }

  let session: Awaited<ReturnType<typeof getServiceSession>>;
  try {
    session = await getServiceSession();
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 },
    );
  }

  const started = Date.now();
  const results = [];

  for (const schedule of due) {
    if (Date.now() - started >= TICK_BUDGET_MS) break;

    // Use the planned occurrence for stable retries and idempotency.
    const result = await executeSchedule({
      schedule,
      scheduled_for: schedule.next_run_at,
      trigger: ReportTrigger.SCHEDULED,
      ...request,
      cookies: session.cookies,
      // Other teams' schedules fail to prevent cross-team data access.
      session_team_id: session.team_id,
    });
    results.push(result);

    await recordSystemAudit({
      team_id: schedule.team_id,
      resource: Resource.REPORTS,
      action: AuditVerb.RUN,
      target_id: schedule.schedule_id,
      changes: { outcome: [null, result.outcome] },
    });
  }

  return NextResponse.json({ processed: results.length, results });
});
