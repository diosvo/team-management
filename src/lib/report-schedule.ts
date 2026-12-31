import { TZDate } from '@date-fns/tz';
import { head } from 'es-toolkit';
import { nth } from 'es-toolkit/compat';
import { delay } from 'es-toolkit/promise';

import { DEFAULT_TIMEZONE, reportDownloadUrl } from '@/utils/constants';
import { formatDateRange, intervalRange } from '@/utils/datetime';
import { Interval, ReportStatus, ReportTrigger } from '@/utils/enum';

import AnalyticsReport from '@/app/(protected)/(overview)/reports/_components/AnalyticsReport';
import EmailLayout from '@/components/common/EmailLayout';
import { isUniqueViolation } from '@/db/pg-error';
import {
  insertReportHistory,
  selectDefaultRecipientEmails,
  updateCompletedReportRun,
  updateReportHistory,
  updateStaleReportRun,
} from '@/db/report';
import type { ReportSchedule } from '@/drizzle/schema';

import {
  dashboardPath,
  renderReportPdf,
  reportExpiresAt,
  reportFilename,
  storeReportPdf,
} from './report';
import { sendEmail } from './resend';

/** Sends at a fixed hour in `DEFAULT_TIMEZONE` (08:00 ICT); no time picker. */
export const SEND_HOUR_LOCAL = 8;

const MAX_ATTEMPTS = 3;
/** In-process backoff: the next daily tick is tomorrow. */
const RETRY_DELAYS_MS = [5_000, 20_000];
/** Pending this long outlived `maxDuration`: safe to take over. */
const STALE_RUN_MS = 10 * 60_000;

/** Next send after `after`: monthly on the 1st, yearly on 1 Jan (local time). */
export function computeNextRun(interval: Interval, after: Date): Date {
  const local = new TZDate(after, DEFAULT_TIMEZONE);
  const yearly = interval === Interval.LAST_YEAR;

  const at = (year: number, month: number) =>
    new TZDate(year, month, 1, SEND_HOUR_LOCAL, 0, 0, DEFAULT_TIMEZONE);

  // Start from the current period's send day; roll forward once it has passed.
  let next = at(local.getFullYear(), yearly ? 0 : local.getMonth());
  if (next <= local) {
    next = yearly
      ? at(local.getFullYear() + 1, 0)
      : at(local.getFullYear(), local.getMonth() + 1);
  }

  return new Date(next.getTime());
}

export interface ExecuteScheduleOptions {
  schedule: ReportSchedule;
  /**
   * The occurrence: `next_run_at` for cron, `now()` for "Run now".
   * - Also the idempotency key.
   */
  scheduled_for: Date;
  trigger: ReportTrigger;
  /** Origin used both to render the dashboard and to build the download link. */
  origin: string;
  /** Session cookies forwarded to the headless browser. */
  cookies: Array<{ name: string; value: string }>;
  /** Team of the session in `cookies`; other teams would leak data. */
  session_team_id: string;
}

export type ExecuteScheduleResult = {
  schedule_id: string;
  outcome: 'sent' | 'failed' | 'skipped_duplicate';
} & Partial<{
  report_id: string;
  error: string;
}>;

/**
 * Runs one occurrence: records the run, stores the PDF, emails, advances `next_run_at`.
 * - Retries in-process; never throws, returns an outcome.
 */
export async function executeSchedule({
  schedule,
  scheduled_for,
  trigger,
  origin,
  cookies,
  session_team_id,
}: ExecuteScheduleOptions): Promise<ExecuteScheduleResult> {
  const { schedule_id, team_id, interval, recipients } = schedule;
  // Resolve the window in the team's zone, not UTC
  const range = intervalRange(
    interval,
    new TZDate(scheduled_for, DEFAULT_TIMEZONE),
  );
  const period = formatDateRange(range);

  // 1. Idempotency gate: insert the run row first. A unique violation means it
  //    already ran: skip, unless it was abandoned (then take over).
  let report_id: string;
  // Step memoization across retries: a Resend failure must not re-render.
  let pathname: Nullable<string> = null;
  try {
    const inserted = head(
      await insertReportHistory({
        team_id,
        schedule_id,
        scheduled_for,
        interval,
        period,
        trigger,
        status: ReportStatus.PENDING,
        attempts: 1,
        started_at: new Date(),
      }),
    )!;
    report_id = inserted.report_id;
  } catch (error) {
    if (!isUniqueViolation(error, 'unique_report_run_occurrence')) {
      return {
        schedule_id,
        outcome: 'failed',
        error: (error as Error).message,
      };
    }

    const stale = await updateStaleReportRun(
      schedule_id,
      scheduled_for,
      new Date(Date.now() - STALE_RUN_MS),
    ).catch(() => undefined);
    if (!stale) return { schedule_id, outcome: 'skipped_duplicate' };

    ({ report_id, pathname } = stale);
  }

  // Never render one team's dashboard into another team's report.
  const foreignSession = session_team_id !== team_id;
  let lastError: unknown = foreignSession
    ? new Error('Report session does not belong to the schedule team')
    : undefined;

  for (let attempt = 1; !foreignSession && attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      if (attempt > 1) {
        await updateReportHistory(report_id, { attempts: attempt });
      }

      // 2. Generate + archive — skipped on retry if the PDF already exists.
      if (!pathname) {
        const buffer = await renderReportPdf({
          origin,
          path: dashboardPath(range),
          cookies,
          period,
        });
        const filename = reportFilename(interval, period);
        ({ pathname } = await storeReportPdf(buffer));
        // Persist immediately so even a failed run records its file.
        await updateReportHistory(report_id, { pathname, filename });
      }

      // 3. Send
      let resend_email_id: Nullable<string> = null;
      if (recipients.length > 0) {
        const response = await sendEmail({
          to: recipients,
          subject: 'Analytics Overview Report',
          html: AnalyticsReport({
            period,
            downloadUrl: `${origin}${reportDownloadUrl(report_id)}`,
          }),
        });
        resend_email_id = response.data?.id ?? null;
      }

      // 4. Success: close the run and advance the schedule atomically.
      await updateCompletedReportRun(
        report_id,
        {
          status: ReportStatus.SUCCESS,
          resend_email_id,
          completed_at: new Date(),
          expires_at: reportExpiresAt(),
        },
        schedule_id,
        {
          last_run_at: new Date(),
          next_run_at: computeNextRun(interval, scheduled_for),
        },
      );
      return { schedule_id, outcome: 'sent', report_id };
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS)
        await delay(nth(RETRY_DELAYS_MS, attempt - 1)!);
    }
  }

  // 5. Final failure: record it and still advance; recover via "Run now".
  const message = (lastError as Error)?.message ?? String(lastError);
  try {
    await updateCompletedReportRun(
      report_id,
      {
        status: ReportStatus.FAILED,
        error: message,
        completed_at: new Date(),
        // A stored file must still age out through the retention job.
        expires_at: pathname ? reportExpiresAt() : null,
      },
      schedule_id,
      { next_run_at: computeNextRun(interval, scheduled_for) },
    );
  } catch {
    // The failed status is best-effort; the run row already exists.
  }

  if (trigger === ReportTrigger.SCHEDULED) {
    await notifyFailure(schedule, period, message, origin);
  }

  return { schedule_id, outcome: 'failed', report_id, error: message };
}

/** Tells coaches/admins a scheduled report failed, linking to its history. */
async function notifyFailure(
  schedule: ReportSchedule,
  period: string,
  error: string,
  origin: string,
) {
  try {
    const emails = await selectDefaultRecipientEmails(schedule.team_id);
    if (emails.length === 0) return;

    await sendEmail({
      to: emails,
      subject: 'Scheduled Report Failed',
      html: EmailLayout(`
        <p style="font-size: 14px; margin-bottom: 8px;">
          The scheduled analytics report for <strong>${period}</strong> could
          not be generated after ${MAX_ATTEMPTS} attempts.
        </p>
        <p style="font-size: 14px; margin-bottom: 8px; color: #666;">
          ${error}
        </p>
        <p style="font-size: 14px;">
          <a href="${origin}/reports">Review it on the Reports page</a> and use
          "Run now" to send it manually.
        </p>
      `),
    });
  } catch {
    // Never let the notification mask the run outcome.
  }
}
