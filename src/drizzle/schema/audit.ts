import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { AuditActorType, AuditStatus, enumValues } from '@/utils/enum';

export const auditActorTypeEnum = pgEnum(
  'audit_actor_type',
  enumValues(AuditActorType),
);
export const auditStatusEnum = pgEnum('audit_status', enumValues(AuditStatus));

/** `{ field: [before, after] }` */
export type AuditChanges = Record<string, [unknown, unknown]>;

/** Insert-only. No foreign keys: rows outlive what they describe. */
export const AuditLogTable = pgTable(
  'audit_log',
  {
    audit_id: uuid().primaryKey().defaultRandom(),
    /** Null for a system job of no team */
    team_id: uuid(),
    /** Null for system jobs */
    actor_id: text(),
    actor_type: auditActorTypeEnum().notNull().default(AuditActorType.USER),
    /** Role at the time */
    actor_role: text(),
    actor_is_captain: boolean().notNull().default(false),
    /** `resource.verb`, _e.g.,_ `match.remove` */
    action: text().notNull(),
    /** Null for denied attempts and bulk actions */
    target_id: text(),
    changes: jsonb().$type<AuditChanges>(),
    status: auditStatusEnum().notNull().default(AuditStatus.SUCCESS),
    /** Required for account removal and role changes */
    reason: text(),
    /** `team.rule_updated_at` in force (attendance) */
    rule_version: timestamp({ withTimezone: true }),
    /** Groups rows of one click */
    request_id: uuid(),
    /** Better Auth session */
    session_id: text(),
    ip: text(),
    occurred_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    recorded_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_log_team').on(table.team_id, table.occurred_at.desc()),
    index('idx_audit_log_target').on(table.target_id),
    index('idx_audit_log_actor').on(table.actor_id, table.occurred_at.desc()),
  ],
);

export type AuditLog = typeof AuditLogTable.$inferSelect;
export type InsertAuditLog = typeof AuditLogTable.$inferInsert;
