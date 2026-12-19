import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';

import type {
  Action,
  AuditStatus,
  AuditSubject,
  AuditVerb,
  Resource,
} from '@/utils/enum';

import type { selectAuditLogs } from '@/db/audit';
import type { AuditChanges } from '@/drizzle/schema/audit';

/** An audit row as the viewer shows it */
export type AuditLogRow = Awaited<ReturnType<typeof selectAuditLogs>>[number];

/** Audit action prefix; `auth` is the sign-in rate limit. */
export type AuditResource = Resource | AuditSubject | 'auth';

export type AuditContext = {
  request_id: string;
} & Partial<{
  session_id: string;
  ip: Nullable<string>;
}>;

/** Stored as `resource.action`, like a `Permission`. */
export type AuditEntry = {
  resource: AuditResource;
  action: Action | AuditVerb | Array<Action>;
} & Partial<{
  target_id: Nullable<string>;
  changes: Nullable<AuditChanges>;
  status: AuditStatus;
  reason: Nullable<string>;
  rule_version: Nullable<Date>; // Team rule version the fact is judged against
}>;

/** A row read for a diff */
export type AuditSnapshot = Nullable<Record<string, unknown>>;

export type AuditedWrite = {
  resource: Resource | AuditSubject; // `locations` → `locations.edit`
  table: PgTable;
  column: PgColumn; // Key column `id` is matched on
  id: Nullish<string>; // Empty for a create
} & Partial<{
  action: Action | AuditVerb; // Replaces the derived create/edit/delete
  values: AuditSnapshot;
  rule_version: Nullable<Date>;
}>;
