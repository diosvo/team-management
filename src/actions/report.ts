'use server';

import { cookies, headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';

import {
  Action,
  AuditSubject,
  AuditVerb,
  ReportTrigger,
  Resource,
} from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited, recordAudit, toChanges } from '@/lib/audit';
import { ACTION_RATE_LIMIT } from '@/lib/rate-limit';
import { computeNextRun, executeSchedule } from '@/lib/report-schedule';
import { requestOrigin } from '@/lib/request';

import { getDbErrorMessage } from '@/db/pg-error';
import {
  deleteReportSchedules,
  insertReportSchedule,
  selectReportHistory,
  selectReportRecipients,
  selectReportSchedule,
  selectReportSchedules,
  updateReportSchedule,
} from '@/db/report';
import { ReportScheduleTable } from '@/drizzle/schema';
import {
  UpsertReportScheduleSchema,
  type UpsertReportScheduleValues,
} from '@/schemas/report';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const reports = withResource(Resource.REPORTS);

const AUDIT = {
  resource: AuditSubject.REPORT_SCHEDULE,
  table: ReportScheduleTable,
  column: ReportScheduleTable.schedule_id,
};

export const getReportRecipients = withAuth(async ({ team_id }) => {
  if (!team_id) return [];
  return await selectReportRecipients(team_id);
});

export const getReportSchedules = reports(
  'view',
  async (user) => await selectReportSchedules(user.team_id),
);

export const getReportHistory = reports(
  'view',
  async (user) => await selectReportHistory(user.team_id),
);

export const upsertReportSchedule = reports(
  ['create', 'edit'],
  async function upsert(
    user,
    schedule_id: string,
    input: UpsertReportScheduleValues,
  ) {
    const parsed = UpsertReportScheduleSchema.safeParse(input);
    if (!parsed.success) return await invalidInput();

    const t = await getTranslations('actions.report');
    // Recompute `next_run_at` on every save
    const values = {
      ...parsed.data,
      team_id: user.team_id,
      next_run_at: computeNextRun(parsed.data.interval, new Date()),
    };

    try {
      await audited(user, { ...AUDIT, id: schedule_id, values }, () =>
        schedule_id
          ? updateReportSchedule(user.team_id, schedule_id, values)
          : insertReportSchedule(values),
      );

      revalidate.reports();

      return ResponseFactory.success(
        t(schedule_id ? 'scheduleUpdated' : 'scheduleAdded'),
      );
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const toggleReportSchedule = reports(
  ['edit'],
  async function toggle(user, schedule_id: string, enabled: boolean) {
    const t = await getTranslations('actions.report');
    try {
      // Recompute from now: no backlog of missed runs
      let next_run_at: Date | undefined;
      if (enabled) {
        const schedule = await selectReportSchedule(user.team_id, schedule_id);
        if (schedule)
          next_run_at = computeNextRun(schedule.interval, new Date());
      }

      await updateReportSchedule(user.team_id, schedule_id, {
        enabled,
        next_run_at,
      });
      await recordAudit(user, {
        resource: AuditSubject.REPORT_SCHEDULE,
        action: AuditVerb.TOGGLE,
        target_id: schedule_id,
        changes: toChanges({ enabled: !enabled }, { enabled }),
      });

      revalidate.reports();

      return ResponseFactory.success(
        t(enabled ? 'scheduleEnabled' : 'scheduleDisabled'),
      );
    } catch {
      return ResponseFactory.error(t('scheduleUpdateFailed'));
    }
  },
);

export const removeReportSchedules = reports(
  ['delete'],
  async function remove(user, schedule_ids: Array<string>) {
    const t = await getTranslations('actions.report');
    try {
      const deleted = await deleteReportSchedules(user.team_id, schedule_ids);
      // Deleted schedules keyed by id.
      const before = Object.fromEntries(
        deleted.map(({ schedule_id, ...schedule }) => [schedule_id, schedule]),
      );
      await recordAudit(user, {
        resource: AuditSubject.REPORT_SCHEDULE,
        action: Action.DELETE,
        changes: toChanges(before),
      });

      revalidate.reports();

      return ResponseFactory.success(
        t('schedulesDeleted', { count: schedule_ids.length }),
      );
    } catch {
      return ResponseFactory.error(t('schedulesDeleteFailed'));
    }
  },
);

/**
 * Runs a schedule now under the current user's session.
 * - `scheduled_for` is `now()`: its own idempotency key.
 * - Also the recovery path after a failed scheduled run.
 */
export const runReportNow = reports(
  ['create', 'edit'],
  async function run(user, schedule_id: string) {
    const t = await getTranslations('actions.report');
    const schedule = await selectReportSchedule(user.team_id, schedule_id);

    if (!schedule) {
      return ResponseFactory.error(t('scheduleNotFound'));
    }

    const request = requestOrigin(await headers());

    if (!request) {
      return ResponseFactory.error(t('unknownOrigin'));
    }

    const cookieStore = await cookies();

    const result = await executeSchedule({
      schedule,
      scheduled_for: new Date(),
      trigger: ReportTrigger.MANUAL,
      ...request,
      cookies: cookieStore.getAll().map(({ name, value }) => ({ name, value })),
      session_team_id: user.team_id,
    });

    await recordAudit(user, {
      resource: Resource.REPORTS,
      action: AuditVerb.RUN,
      target_id: schedule_id,
      changes: toChanges(null, { outcome: result.outcome }),
    });

    revalidate.reports();

    return result.outcome === 'sent'
      ? ResponseFactory.success(t('generated'))
      : ResponseFactory.error(result.error ?? t('generateFailed'));
  },
  ACTION_RATE_LIMIT.email,
);
