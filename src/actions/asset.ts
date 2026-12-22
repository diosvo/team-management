'use server';

import { getTranslations } from 'next-intl/server';

import { Resource } from '@/utils/enum';
import { ResponseFactory } from '@/utils/response';

import { audited } from '@/lib/audit';

import {
  deleteAsset,
  insertAsset,
  selectAssets,
  updateAsset,
} from '@/db/asset';
import { getDbErrorMessage } from '@/db/pg-error';
import { AssetTable } from '@/drizzle/schema';
import {
  UpsertAssetSchema,
  type UpsertAssetSchemaValues,
} from '@/schemas/asset';

import { withAuth, withResource } from './auth';
import { revalidate } from './cache';
import { invalidInput } from './input';

const assets = withResource(Resource.ASSETS);

const AUDIT = {
  resource: Resource.ASSETS,
  table: AssetTable,
  column: AssetTable.asset_id,
};

export const getAssets = withAuth(
  async ({ team_id }) => await selectAssets(team_id),
);

export const upsertAsset = assets(
  ['create', 'edit'],
  async function upsert(
    user,
    asset_id: string,
    asset: UpsertAssetSchemaValues,
  ) {
    const parsed = UpsertAssetSchema.safeParse(asset);
    if (!parsed.success) return await invalidInput();

    const t = await getTranslations('actions.asset');
    const newData = { ...parsed.data, team_id: user.team_id };

    try {
      await audited(user, { ...AUDIT, id: asset_id, values: newData }, () =>
        asset_id ? updateAsset(asset_id, newData) : insertAsset(newData),
      );

      revalidate.assets();

      return ResponseFactory.success(t(asset_id ? 'updated' : 'added'));
    } catch (error) {
      const { message } = getDbErrorMessage(error);
      return ResponseFactory.error(message);
    }
  },
);

export const removeAsset = assets(
  ['delete'],
  async function remove(user, asset_id: string) {
    const t = await getTranslations('actions.asset');
    try {
      await audited(user, { ...AUDIT, id: asset_id }, () =>
        deleteAsset(asset_id),
      );

      revalidate.assets();

      return ResponseFactory.success(t('deleted'));
    } catch {
      return ResponseFactory.error(t('deleteFailed'));
    }
  },
);
