'use server';

import { getTranslations } from 'next-intl/server';

import { Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';

import {
  deleteLocation,
  insertLocation,
  selectLocations,
  updateLocation,
} from '@/db/location';
import { getDbErrorMessage } from '@/db/pg-error';
import { LocationTable } from '@/drizzle/schema';
import {
  UpsertLocationSchema,
  type UpsertLocationSchemaValues,
} from '@/schemas/location';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const locations = withResource(Resource.LOCATIONS);

const AUDIT = {
  resource: Resource.LOCATIONS,
  table: LocationTable,
  column: LocationTable.location_id,
};

export const getLocations = withAuth(selectLocations);

export const upsertLocation = locations(
  ['create', 'edit'],
  async function upsert(
    user,
    location_id: string,
    values: UpsertLocationSchemaValues,
  ) {
    const parsed = UpsertLocationSchema.safeParse(values);
    if (!parsed.success) return await invalidInput();
    const location = parsed.data;

    const t = await getTranslations('actions.location');
    try {
      await audited(
        user,
        { ...AUDIT, id: location_id, values: location },
        () =>
          location_id
            ? updateLocation(location_id, location)
            : insertLocation(location),
      );

      revalidate.locations();

      return ResponseFactory.success(t(location_id ? 'updated' : 'added'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeLocation = locations(
  ['delete'],
  async function remove(user, location_id: string) {
    const t = await getTranslations('actions.location');
    try {
      await audited(user, { ...AUDIT, id: location_id }, () =>
        deleteLocation(location_id),
      );

      revalidate.locations();

      return ResponseFactory.success(t('deleted'));
    } catch {
      return ResponseFactory.error(t('deleteFailed'));
    }
  },
);
