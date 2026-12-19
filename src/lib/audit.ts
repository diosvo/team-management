/**
 * Audit log: who changed what, when and why.
 * Rows are written after the change and never throw.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { isEqual, isPlainObject } from 'es-toolkit';

import { AuditActorType, type AuditStatus } from '@/utils/enum';

import { insertAuditLog, selectAuditSnapshot } from '@/db/audit';
import type { AuditChanges } from '@/drizzle/schema/audit';
import type { User } from '@/drizzle/schema/user';

export type AuditContext = {
  request_id: string;
  session_id?: string;
  ip?: Nullable<string>;
};

export const auditContext = new AsyncLocalStorage<AuditContext>();

export type AuditEntry = {
  /** `resource.verb`, _e.g.,_ `match.remove` */
  action: string;
  target_id?: Nullable<string>;
  changes?: Nullable<AuditChanges>;
  status?: AuditStatus;
  reason?: Nullable<string>;
  /** Team rule version the fact is judged against */
  rule_version?: Nullable<Date>;
};

/** Never kept */
const SECRET_FIELD = /password|token|secret|hash|otp/i;
/** Change on every write */
const IGNORED_FIELDS = new Set(['created_at', 'updated_at']);

type Row = Nullable<Record<string, unknown>>;

/** Drops secret fields at any depth */
function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (!isPlainObject(value)) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([field]) => !SECRET_FIELD.test(field))
      .map(([field, nested]) => [field, stripSecrets(nested)]),
  );
}

/** `{ field: [before, after] }` of the fields that differ; `null` if none */
export function toChanges(before?: Row, after?: Row): Nullable<AuditChanges> {
  const fields = Object.keys(after ?? before ?? {});
  const changes: AuditChanges = {};

  for (const field of fields) {
    if (IGNORED_FIELDS.has(field) || SECRET_FIELD.test(field)) continue;
    const from = stripSecrets(before?.[field] ?? null);
    const to = stripSecrets(after?.[field] ?? null);
    if (isEqual(from, to)) continue;

    changes[field] = [from, to];
  }

  return Object.keys(changes).length > 0 ? changes : null;
}

/** Writes `user`'s audit row; logs any failure */
export async function recordAudit(user: User, entry: AuditEntry) {
  const context = auditContext.getStore();

  try {
    await insertAuditLog({
      team_id: user.team_id,
      actor_id: user.id,
      actor_type: AuditActorType.USER,
      actor_role: user.role,
      actor_is_captain: user.is_captain ?? false,
      ...entry,
      request_id: context?.request_id,
      session_id: context?.session_id,
      ip: context?.ip,
    });
  } catch (error) {
    console.error(`[audit] could not record ${entry.action}`, error);
  }
}

/** Writes a cron or webhook audit row; logs any failure */
export async function recordSystemAudit({
  team_id = null,
  ...entry
}: AuditEntry & { team_id?: Nullable<string> }) {
  const context = auditContext.getStore();

  try {
    await insertAuditLog({
      team_id,
      actor_id: null,
      actor_type: AuditActorType.SYSTEM,
      ...entry,
      request_id: context?.request_id ?? randomUUID(),
    });
  } catch (error) {
    console.error(`[audit] could not record ${entry.action}`, error);
  }
}

/** The row before it changes; `null` if unreadable */
export async function snapshot(
  ...args: Parameters<typeof selectAuditSnapshot>
): Promise<Row> {
  try {
    return (await selectAuditSnapshot(...args)) ?? null;
  } catch {
    return null;
  }
}

export type AuditedWrite = {
  /** _e.g.,_ `location` → `location.update` */
  resource: string;
  verb?: string;
  table: PgTable;
  /** Key column `id` is matched on */
  column: PgColumn;
  /** Empty for a create */
  id: Nullish<string>;
  /** What the write sets; none for a delete */
  values?: Row;
  /** Team rule version the fact is judged against */
  rule_version?: Nullable<Date>;
};

/**
 * Runs `write`, then records `create` (no `id`), `update` (`values`) or
 * `remove`. A failed write records nothing.
 */
export async function audited<T>(
  user: User,
  { resource, verb, table, column, id, values, rule_version }: AuditedWrite,
  write: () => Promise<T>,
): Promise<T> {
  const before = id ? await snapshot(table, column, id) : null;
  const result = await write();
  const derived = !id ? 'create' : values ? 'update' : 'remove';

  await recordAudit(user, {
    action: `${resource}.${verb ?? derived}`,
    target_id: id || null,
    changes: toChanges(before, values),
    rule_version,
  });

  return result;
}
