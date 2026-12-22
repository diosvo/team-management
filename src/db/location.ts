import { asc, eq } from 'drizzle-orm';

import { CACHE_TAG } from '@/utils/constants';

import { cached } from '@/lib/data-cache';

import db from '@/drizzle';
import {
  type InsertLocation,
  type LocationItem,
  LocationTable,
} from '@/drizzle/schema';

const loadLocations = cached(CACHE_TAG.LOCATIONS, async () =>
  db.query.LocationTable.findMany({
    columns: { location_id: true, name: true, address: true, updated_at: true },
    orderBy: asc(LocationTable.name),
  }),
);

export async function selectLocations(): Promise<Array<LocationItem>> {
  try {
    const locations = await loadLocations();

    return locations.map((location) => ({
      ...location,
      updated_at: new Date(location.updated_at),
    }));
  } catch {
    return [];
  }
}

export async function insertLocation(match: InsertLocation) {
  return await db
    .insert(LocationTable)
    .values(match)
    .returning({ location_id: LocationTable.location_id });
}

export async function updateLocation(
  location_id: string,
  match: InsertLocation,
) {
  return await db
    .update(LocationTable)
    .set(match)
    .where(eq(LocationTable.location_id, location_id));
}

export async function deleteLocation(location_id: string) {
  return await db
    .delete(LocationTable)
    .where(eq(LocationTable.location_id, location_id));
}
