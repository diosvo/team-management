import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import {
  enumValues,
  RepeatUnit,
  SessionStatus,
  SessionType,
} from '@/utils/enum';

import { AttendanceTable } from './attendance';
import { CoachTable } from './coach';
import { LocationTable } from './location';
import { TeamTable } from './team';

import { created_at, updated_at } from '../helpers';

export const sessionStatusEnum = pgEnum(
  'session_status',
  enumValues(SessionStatus),
);

export const sessionTypeEnum = pgEnum('session_type', enumValues(SessionType));

export const sessionRepeatUnitEnum = pgEnum(
  'session_repeat_unit',
  enumValues(RepeatUnit),
);

/**
 * Repeatable weekly training slot.
 * - Generates editable, movable, cancellable session rows.
 * - Sessions keep a link to their template.
 */
export const SessionTemplateTable = pgTable(
  'session_template',
  {
    template_id: uuid().primaryKey().defaultRandom(),
    team_id: uuid()
      .notNull()
      .references(() => TeamTable.team_id, { onDelete: 'cascade' }),
    location_id: uuid().references(() => LocationTable.location_id, {
      onDelete: 'set null',
    }),
    name: varchar({ length: 64 }).notNull(),
    type: sessionTypeEnum().notNull().default(SessionType.TRAINING),
    // "Repeat every <repeat_every> <repeat_unit>", counted from `created_at`.
    repeat_every: smallint().notNull().default(1),
    repeat_unit: sessionRepeatUnitEnum().notNull().default(RepeatUnit.WEEK),
    // ISO weekdays (1 = Monday … 7 = Sunday, like `getISODay`) for weekly repeats
    days_of_week: smallint()
      .array()
      .notNull()
      .default(sql`'{}'`),
    start_time: time().notNull(),
    end_time: time().notNull(),
    is_active: boolean().notNull().default(true),
    created_at,
    updated_at,
  },
  (table) => [
    check('template_repeat_every', sql`${table.repeat_every} BETWEEN 1 AND 30`),
    check(
      'template_days_of_week',
      sql`${table.days_of_week} <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[] AND (${table.repeat_unit} = 'day' OR cardinality(${table.days_of_week}) > 0)`,
    ),
    check('template_time_range', sql`${table.end_time} > ${table.start_time}`),
  ],
);

export const TrainingSessionTable = pgTable(
  'training_session',
  {
    session_id: uuid().primaryKey().defaultRandom(),
    team_id: uuid()
      .notNull()
      .references(() => TeamTable.team_id, { onDelete: 'cascade' }),
    coach_id: text().references(() => CoachTable.id, { onDelete: 'set null' }),
    location_id: uuid().references(() => LocationTable.location_id, {
      onDelete: 'set null',
    }),
    // Template link, nullable if its template is deleted.
    template_id: uuid().references(() => SessionTemplateTable.template_id, {
      onDelete: 'set null',
    }),
    type: sessionTypeEnum().notNull().default(SessionType.TRAINING),
    date: date().notNull(),
    start_time: time().notNull(),
    end_time: time().notNull(),
    status: sessionStatusEnum().notNull().default(SessionStatus.SCHEDULED),
    // Squad threshold: fewer available players than this raises a warning.
    min_players: smallint(),
    notes: varchar({ length: 256 }),
    // Why staff published despite a blocking conflict.
    override_reason: varchar({ length: 256 }),
    created_at,
    updated_at,
  },
  (table) => [
    // Required as the target of attendance's composite (session_id, date) foreign key.
    unique('training_session_id_date_unique').on(table.session_id, table.date),
    // Every list filters by team and date range
    index('idx_training_session_team_date').on(table.team_id, table.date),
    check('session_min_players', sql`${table.min_players} > 0`),
  ],
);

export const SessionTemplateRelations = relations(
  SessionTemplateTable,
  ({ one, many }) => ({
    team: one(TeamTable, {
      fields: [SessionTemplateTable.team_id],
      references: [TeamTable.team_id],
    }),
    location: one(LocationTable, {
      fields: [SessionTemplateTable.location_id],
      references: [LocationTable.location_id],
    }),
    sessions: many(TrainingSessionTable),
  }),
);

export const TrainingSessionRelations = relations(
  TrainingSessionTable,
  ({ one, many }) => ({
    team: one(TeamTable, {
      fields: [TrainingSessionTable.team_id],
      references: [TeamTable.team_id],
    }),
    location: one(LocationTable, {
      fields: [TrainingSessionTable.location_id],
      references: [LocationTable.location_id],
    }),
    coach: one(CoachTable, {
      fields: [TrainingSessionTable.coach_id],
      references: [CoachTable.id],
    }),
    template: one(SessionTemplateTable, {
      fields: [TrainingSessionTable.template_id],
      references: [SessionTemplateTable.template_id],
    }),
    attendances: many(AttendanceTable),
  }),
);

export type TrainingSession = typeof TrainingSessionTable.$inferSelect;
export type InsertTrainingSession = typeof TrainingSessionTable.$inferInsert;
export type SessionTemplate = typeof SessionTemplateTable.$inferSelect;
export type InsertSessionTemplate = typeof SessionTemplateTable.$inferInsert;
