import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  lte,
  ne,
  or,
} from 'drizzle-orm';

import { type EmailStatus, ReportStatus, UserRole } from '@/utils/enum';

import { hasRealEmail } from '@/db/account';
import db from '@/drizzle';
import {
  type InsertReportHistory,
  type InsertReportSchedule,
  PlayerTable,
  ReportHistoryTable,
  ReportScheduleTable,
  UserTable,
} from '@/drizzle/schema';

/** Roles that always receive scheduled reports and are not user-selectable. */
const DEFAULT_REPORT_ROLES = [UserRole.COACH, UserRole.SUPER_ADMIN];

/** Members a user can pick as report recipients. */
export async function selectReportRecipients(team_id: string) {
  try {
    return await db.query.UserTable.findMany({
      where: and(eq(UserTable.team_id, team_id), hasRealEmail()),
      columns: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });
  } catch {
    return [];
  }
}

/**
 * Emails that always receive a report.
 * @default Coach, Super Admin and team captain
 */
export async function selectDefaultRecipientEmails(
  team_id: string,
): Promise<Array<string>> {
  try {
    const rows = await db
      .selectDistinct({ email: UserTable.email })
      .from(UserTable)
      .leftJoin(PlayerTable, eq(PlayerTable.id, UserTable.id))
      .where(
        and(
          eq(UserTable.team_id, team_id),
          hasRealEmail(),
          or(
            inArray(UserTable.role, DEFAULT_REPORT_ROLES),
            eq(PlayerTable.is_captain, true),
          ),
        ),
      );
    return rows.map((row) => row.email);
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/*                              Report schedules                              */
/* -------------------------------------------------------------------------- */

/** A team's report schedules, newest first. */
export async function selectReportSchedules(team_id: string) {
  try {
    return await db.query.ReportScheduleTable.findMany({
      where: eq(ReportScheduleTable.team_id, team_id),
      orderBy: desc(ReportScheduleTable.created_at),
    });
  } catch {
    return [];
  }
}

/**
 * Claims due schedules, oldest first.
 * - `FOR UPDATE SKIP LOCKED` keeps overlapping ticks apart.
 * - The unique run index is the backup.
 */
export async function selectDueSchedulesForUpdate(limit: number) {
  try {
    return await db.transaction(async (tx) =>
      tx
        .select()
        .from(ReportScheduleTable)
        .where(
          and(
            eq(ReportScheduleTable.enabled, true),
            lte(ReportScheduleTable.next_run_at, new Date()),
          ),
        )
        .orderBy(asc(ReportScheduleTable.next_run_at))
        .limit(limit)
        .for('update', { skipLocked: true }),
    );
  } catch {
    return [];
  }
}

// Team-scoped: no caller reaches another team's schedule by id

export async function selectReportSchedule(
  team_id: string,
  schedule_id: string,
) {
  return await db.query.ReportScheduleTable.findFirst({
    where: and(
      eq(ReportScheduleTable.team_id, team_id),
      eq(ReportScheduleTable.schedule_id, schedule_id),
    ),
  });
}

export async function insertReportSchedule(schedule: InsertReportSchedule) {
  return await db
    .insert(ReportScheduleTable)
    .values(schedule)
    .returning({ schedule_id: ReportScheduleTable.schedule_id });
}

export async function updateReportSchedule(
  team_id: string,
  schedule_id: string,
  schedule: Partial<InsertReportSchedule>,
) {
  return await db
    .update(ReportScheduleTable)
    .set(schedule)
    .where(
      and(
        eq(ReportScheduleTable.team_id, team_id),
        eq(ReportScheduleTable.schedule_id, schedule_id),
      ),
    );
}

export async function deleteReportSchedules(
  team_id: string,
  schedule_ids: Array<string>,
) {
  return await db
    .delete(ReportScheduleTable)
    .where(
      and(
        eq(ReportScheduleTable.team_id, team_id),
        inArray(ReportScheduleTable.schedule_id, schedule_ids),
      ),
    )
    .returning({
      schedule_id: ReportScheduleTable.schedule_id,
      interval: ReportScheduleTable.interval,
      recipients: ReportScheduleTable.recipients,
      enabled: ReportScheduleTable.enabled,
    });
}

/* -------------------------------------------------------------------------- */
/*                               Report history                               */
/* -------------------------------------------------------------------------- */

/** A team's generated reports, newest first. */
export async function selectReportHistory(team_id: string) {
  try {
    return await db.query.ReportHistoryTable.findMany({
      where: eq(ReportHistoryTable.team_id, team_id),
      orderBy: desc(ReportHistoryTable.created_at),
    });
  } catch {
    return [];
  }
}

export async function selectReportById(report_id: string) {
  return await db.query.ReportHistoryTable.findFirst({
    where: eq(ReportHistoryTable.report_id, report_id),
  });
}

export async function insertReportHistory(report: InsertReportHistory) {
  return await db
    .insert(ReportHistoryTable)
    .values(report)
    .returning({ report_id: ReportHistoryTable.report_id });
}

export async function updateReportHistory(
  report_id: string,
  report: Partial<InsertReportHistory>,
) {
  return await db
    .update(ReportHistoryTable)
    .set(report)
    .where(eq(ReportHistoryTable.report_id, report_id));
}

/**
 * Takes over a run left `pending` since before `stale_before` (its tick died).
 * - Atomic: overlapping ticks can't both reclaim it.
 * - Returns nothing when live or closed.
 */
export async function updateStaleReportRun(
  schedule_id: string,
  scheduled_for: Date,
  stale_before: Date,
) {
  const [run] = await db
    .update(ReportHistoryTable)
    .set({ attempts: 1, started_at: new Date(), error: null })
    .where(
      and(
        eq(ReportHistoryTable.schedule_id, schedule_id),
        eq(ReportHistoryTable.scheduled_for, scheduled_for),
        eq(ReportHistoryTable.status, ReportStatus.PENDING),
        lt(ReportHistoryTable.started_at, stale_before),
      ),
    )
    .returning({
      report_id: ReportHistoryTable.report_id,
      pathname: ReportHistoryTable.pathname,
    });
  return run as typeof run | undefined;
}

/** Closes a run and advances its schedule atomically, so it can't double-send. */
export async function updateCompletedReportRun(
  report_id: string,
  report: Partial<InsertReportHistory>,
  schedule_id: string,
  schedule: Partial<InsertReportSchedule>,
) {
  return await db.transaction(async (tx) => {
    await tx
      .update(ReportHistoryTable)
      .set(report)
      .where(eq(ReportHistoryTable.report_id, report_id));
    await tx
      .update(ReportScheduleTable)
      .set(schedule)
      .where(eq(ReportScheduleTable.schedule_id, schedule_id));
  });
}

/** Stores the Resend webhook's delivery status on the run. */
export async function updateDeliveryStatus(
  resend_email_id: string,
  delivery_status: EmailStatus,
) {
  return await db
    .update(ReportHistoryTable)
    .set({ delivery_status })
    .where(eq(ReportHistoryTable.resend_email_id, resend_email_id))
    .returning({
      report_id: ReportHistoryTable.report_id,
      team_id: ReportHistoryTable.team_id,
    });
}

/** Stored reports past expiry, for the retention job. */
export async function selectExpiredReports(now: Date) {
  try {
    return await db.query.ReportHistoryTable.findMany({
      where: and(
        isNotNull(ReportHistoryTable.pathname),
        isNotNull(ReportHistoryTable.expires_at),
        lt(ReportHistoryTable.expires_at, now),
        ne(ReportHistoryTable.status, ReportStatus.EXPIRED),
      ),
    });
  } catch {
    return [];
  }
}

/** Marks reports expired and drops their files. */
export async function updateExpiredReports(report_ids: Array<string>) {
  return await db
    .update(ReportHistoryTable)
    .set({ status: ReportStatus.EXPIRED, pathname: null })
    .where(inArray(ReportHistoryTable.report_id, report_ids));
}
