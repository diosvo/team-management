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

/** Insert-only, no foreign keys, so rows outlive their targets. */
export const AuditLogTable = pgTable(
  'audit_log',
  {
    audit_id: uuid().primaryKey().defaultRandom(),
    team_id: uuid(), // Null for a system job of no team
    actor_id: text(), // Null for system jobs
    actor_type: auditActorTypeEnum().notNull().default(AuditActorType.USER),
    actor_role: text(), // Role at the time
    actor_is_captain: boolean().notNull().default(false),
    action: text().notNull(), // `resource.action`, e.g. `matches.delete`
    target_id: text(), // Null for denied attempts and bulk actions
    changes: jsonb().$type<AuditChanges>(),
    status: auditStatusEnum().notNull().default(AuditStatus.SUCCESS),
    reason: text(), // Required for account removal and role changes
    rule_version: timestamp({ withTimezone: true }), // `team.rule_updated_at` in force (attendance)
    request_id: uuid(), // Groups rows of one click
    session_id: text(), // Better Auth session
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
