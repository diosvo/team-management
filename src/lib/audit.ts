/** Audit log writers: record after the change, never throw. */

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { isEqual, isPlainObject } from 'es-toolkit';

import { AUDIT_IGNORED_FIELDS, AUDIT_SECRET_FIELD } from '@/utils/constants';
import { Action, AuditActorType } from '@/utils/enum';

import { insertAuditLog, selectAuditSnapshot } from '@/db/audit';
import type { AuditChanges } from '@/drizzle/schema/audit';
import type { User } from '@/drizzle/schema/user';
import type {
  AuditContext,
  AuditedWrite,
  AuditEntry,
  AuditSnapshot,
} from '@/types/audit';

export const auditContext = new AsyncLocalStorage<AuditContext>();

/** Drops secret fields at any depth */
function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (!isPlainObject(value)) return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([field]) => !AUDIT_SECRET_FIELD.test(field))
      .map(([field, nested]) => [field, stripSecrets(nested)]),
  );
}

/** `{ field: [before, after] }` of the fields that differ; `null` if none */
export function toChanges(
  before?: AuditSnapshot,
  after?: AuditSnapshot,
): Nullable<AuditChanges> {
  const fields = Object.keys(after ?? before ?? {});
  const changes: AuditChanges = {};

  for (const field of fields) {
    if (AUDIT_IGNORED_FIELDS.has(field) || AUDIT_SECRET_FIELD.test(field))
      continue;

    const from = stripSecrets(before?.[field] ?? null);
    const to = stripSecrets(after?.[field] ?? null);

    if (isEqual(from, to)) continue;

    changes[field] = [from, to];
  }

  return Object.keys(changes).length > 0 ? changes : null;
}

/** `{ resource: 'matches', action: ['edit', 'delete'] }` → `matches.edit+delete` */
const toAction = ({ resource, action }: AuditEntry) =>
  `${resource}.${[action].flat().join('+')}`;

/** Writes `user`'s audit row; logs any failure */
export async function recordAudit(
  user: User,
  { resource, action, ...entry }: AuditEntry,
) {
  const context = auditContext.getStore();
  const name = toAction({ resource, action });
  const { request_id, session_id, ip } = context ?? {};

  try {
    await insertAuditLog({
      team_id: user.team_id,
      actor_id: user.id,
      actor_type: AuditActorType.USER,
      actor_role: user.role,
      actor_is_captain: user.is_captain ?? false,
      ...entry,
      action: name,
      request_id,
      session_id,
      ip,
    });
  } catch (error) {
    console.error(`[audit] could not record ${name}`, error);
  }
}

/** Writes a cron or webhook audit row; logs any failure */
export async function recordSystemAudit({
  team_id = null,
  resource,
  action,
  ...entry
}: AuditEntry & { team_id?: Nullable<string> }) {
  const context = auditContext.getStore();
  const name = toAction({ resource, action });

  try {
    await insertAuditLog({
      team_id,
      actor_id: null,
      actor_type: AuditActorType.SYSTEM,
      ...entry,
      action: name,
      request_id: context?.request_id ?? randomUUID(),
    });
  } catch (error) {
    console.error(`[audit] could not record ${name}`, error);
  }
}

/** The row before it changes; `null` if unreadable */
export async function snapshot(
  ...args: Parameters<typeof selectAuditSnapshot>
): Promise<AuditSnapshot> {
  try {
    return (await selectAuditSnapshot(...args)) ?? null;
  } catch {
    return null;
  }
}

/** A create's key, from the row its insert returned; `null` if none */
function createdId<T>(result: T, key: string) {
  const row = Array.isArray(result) ? result[0] : result;
  const value = isPlainObject(row) ? row[key] : undefined;
  return typeof value === 'string' ? value : null;
}

/**
 * Runs `write`, then records:
 * - create (no `id`)
 * - edit (`values`)
 * - delete
 * A failed write records nothing.
 */
export async function audited<T>(
  user: User,
  { resource, action, table, column, id, values, rule_version }: AuditedWrite,
  write: () => T,
): Promise<Awaited<T>> {
  const before = id ? await snapshot(table, column, id, user.team_id) : null;
  const result = await write();
  const verb = !id ? Action.CREATE : values ? Action.EDIT : Action.DELETE;

  await recordAudit(user, {
    resource,
    action: action ?? verb,
    target_id: id || createdId(result, column.name),
    changes: toChanges(before, values),
    rule_version,
  });

  return result;
}
