import {
  and,
  between,
  desc,
  eq,
  getTableColumns,
  inArray,
  lt,
  sql,
} from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';

import { AUDIT_LOG_LIMIT, DEFAULT_TIMEZONE } from '@/utils/constants';

import db from '@/drizzle';
import {
  AuditLogTable,
  type InsertAuditLog,
  TeamTable,
  UserTable,
} from '@/drizzle/schema';
import type { DateRange } from '@/types/common';

export async function insertAuditLog(entry: InsertAuditLog) {
  return await db.insert(AuditLogTable).values(entry);
}

export async function selectAuditLogs(
  team_ids: Nullable<Array<string>>,
  { from, to }: DateRange,
) {
  try {
    return await db
      .select({
        audit_id: AuditLogTable.audit_id,
        team_id: AuditLogTable.team_id,
        team_name: TeamTable.name,
        actor_id: AuditLogTable.actor_id,
        actor_name: UserTable.name,
        actor_type: AuditLogTable.actor_type,
        actor_role: AuditLogTable.actor_role,
        actor_is_captain: AuditLogTable.actor_is_captain,
        action: AuditLogTable.action,
        target_id: AuditLogTable.target_id,
        changes: AuditLogTable.changes,
        status: AuditLogTable.status,
        reason: AuditLogTable.reason,
        rule_version: AuditLogTable.rule_version,
        ip: AuditLogTable.ip,
        occurred_at: AuditLogTable.occurred_at,
      })
      .from(AuditLogTable)
      .leftJoin(UserTable, eq(UserTable.id, AuditLogTable.actor_id))
      .leftJoin(TeamTable, eq(TeamTable.team_id, AuditLogTable.team_id))
      .where(
        and(
          team_ids ? inArray(AuditLogTable.team_id, team_ids) : undefined,
          between(
            sql`(${AuditLogTable.occurred_at} AT TIME ZONE ${DEFAULT_TIMEZONE})::date`,
            from,
            to,
          ),
        ),
      )
      .orderBy(desc(AuditLogTable.occurred_at))
      .limit(AUDIT_LOG_LIMIT);
  } catch {
    return [];
  }
}

export async function deleteAuditLogs(cutoff: Date) {
  const result = await db
    .delete(AuditLogTable)
    .where(lt(AuditLogTable.occurred_at, cutoff));

  return result.rowCount ?? 0;
}

/** The row before a write; scoped to `team_id` like a team-owned write */
export async function selectAuditSnapshot(
  table: PgTable,
  column: PgColumn,
  id: string,
  team_id: string,
) {
  const owner = getTableColumns(table).team_id;
  const [row] = await db
    .select()
    .from(table)
    .where(
      and(
        eq(column, id),
        owner && owner !== column ? eq(owner, team_id) : undefined,
      ),
    )
    .limit(1);

  return row as Record<string, unknown> | undefined;
}
