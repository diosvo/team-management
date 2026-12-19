import { asc, desc, eq } from 'drizzle-orm';

import { AssetCondition } from '@/utils/enum';

import db from '@/drizzle';
import { AssetTable, type InsertAsset } from '@/drizzle/schema/asset';

export async function selectAssets(team_id: string) {
  try {
    const assets = await db.query.AssetTable.findMany({
      where: eq(AssetTable.team_id, team_id),
      orderBy: [desc(AssetTable.acquired_date), asc(AssetTable.name)],
      with: {
        user: {
          columns: {
            name: true,
          },
        },
      },
    });

    const stats = {
      total_items: assets.reduce((sum, asset) => sum + asset.quantity, 0),
      need_replacement: assets.filter(
        (asset) => asset.condition === AssetCondition.POOR,
      ).length,
      obsolete_count: assets.filter(
        (asset) => asset.condition === AssetCondition.OBSOLETE,
      ).length,
    };

    return {
      stats,
      data: assets,
    };
  } catch {
    return {
      stats: { total_items: 0, need_replacement: 0, obsolete_count: 0 },
      data: [],
    };
  }
}

export async function insertAsset(asset: InsertAsset) {
  return await db
    .insert(AssetTable)
    .values(asset)
    .returning({ asset_id: AssetTable.asset_id });
}

export async function updateAsset(asset_id: string, asset: InsertAsset) {
  return await db
    .update(AssetTable)
    .set(asset)
    .where(eq(AssetTable.asset_id, asset_id));
}

export async function deleteAsset(asset_id: string) {
  return await db.delete(AssetTable).where(eq(AssetTable.asset_id, asset_id));
}
