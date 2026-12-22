import { relations } from 'drizzle-orm';
import { pgTable, uuid, varchar } from 'drizzle-orm/pg-core';

import { MatchTable } from './match';

import { created_at, updated_at } from '../helpers';

export const LocationTable = pgTable('location', {
  location_id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 128 }).notNull(),
  address: varchar({ length: 256 }).notNull(),
  created_at,
  updated_at,
});

export const LocationRelations = relations(LocationTable, ({ many }) => ({
  matches: many(MatchTable),
}));

export type Location = typeof LocationTable.$inferSelect;
/** A venue, as lists show it. */
export type LocationItem = Omit<Location, 'created_at'>;
export type InsertLocation = typeof LocationTable.$inferInsert;
