import { revalidate } from '@/actions/cache';
import {
  deleteAsset,
  insertAsset,
  selectAssets,
  updateAsset,
} from '@/db/asset';
import { getDbErrorMessage } from '@/db/pg-error';
import { MOCK_ASSET, MOCK_ASSET_INPUT } from '@/test/mocks/asset';
import {
  mockWithAuth,
  mockWithResource,
  mockWithResourceAction,
} from '@/test/mocks/auth';
import { MOCK_TEAM } from '@/test/mocks/team';

import { getAssets, removeAsset, upsertAsset } from './asset';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/asset', () => ({
  selectAssets: vi.fn(),
  insertAsset: vi.fn(),
  updateAsset: vi.fn(),
  deleteAsset: vi.fn(),
}));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    assets: vi.fn(),
  },
}));

const MOCK_ASSETS_RESPONSE = {
  stats: {
    total_items: 1,
    need_replacement: 0,
    obsolete_count: 0,
  },
  data: [MOCK_ASSET],
};

describe('permissions', () => {
  test('scopes to the assets resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('assets');
  });

  test('upsertAsset requires create and edit actions', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['create', 'edit'],
      expect.objectContaining({ name: 'upsert' }),
    );
  });

  test('removeAsset requires delete action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['delete'],
      expect.objectContaining({ name: 'remove' }),
    );
  });
});

describe('Asset Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockResult = {
    rows: [],
    rowCount: 1,
    oid: 0,
    fields: [],
  };

  describe('getAssets', () => {
    test('calls getAssets with team_id', async () => {
      vi.mocked(selectAssets).mockResolvedValue(MOCK_ASSETS_RESPONSE);

      const result = await getAssets();

      expect(selectAssets).toHaveBeenCalledWith(MOCK_TEAM.team_id);
      expect(result).toEqual(MOCK_ASSETS_RESPONSE);
    });

    test('returns empty response when no assets exist', async () => {
      const emptyResponse = {
        stats: { total_items: 0, need_replacement: 0, obsolete_count: 0 },
        data: [],
      };
      vi.mocked(selectAssets).mockResolvedValue(emptyResponse);

      const result = await getAssets();
      expect(result).toEqual(emptyResponse);
    });

    test('propagates errors from getAssets', async () => {
      const message = 'Database error';
      const error = new Error(message);
      vi.mocked(selectAssets).mockRejectedValue(error);

      await expect(getAssets()).rejects.toThrow(message);
    });
  });

  describe('upsertAsset', () => {
    test('refuses invalid values without saving', async () => {
      const result = await upsertAsset('', {
        ...MOCK_ASSET_INPUT,
        quantity: 0,
      });

      expect(insertAsset).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('drops fields outside the form', async () => {
      await upsertAsset(MOCK_ASSET.asset_id, MOCK_ASSET);

      expect(updateAsset).toHaveBeenCalledWith(MOCK_ASSET.asset_id, {
        ...MOCK_ASSET_INPUT,
        team_id: MOCK_TEAM.team_id,
      });
    });

    test('updates existing asset and revalidates cache', async () => {
      vi.mocked(updateAsset).mockResolvedValue({
        ...mockResult,
        command: 'UPDATE',
      });

      const result = await upsertAsset(MOCK_ASSET.asset_id, MOCK_ASSET_INPUT);

      expect(updateAsset).toHaveBeenCalledWith(MOCK_ASSET.asset_id, {
        ...MOCK_ASSET_INPUT,
        team_id: MOCK_TEAM.team_id,
      });
      expect(insertAsset).not.toHaveBeenCalled();
      expect(revalidate.assets).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated asset successfully',
      });
    });

    test('inserts new asset when asset_id is empty', async () => {
      vi.mocked(insertAsset).mockResolvedValue([{ asset_id: 'new-id' }]);

      const result = await upsertAsset('', MOCK_ASSET_INPUT);

      expect(insertAsset).toHaveBeenCalledWith({
        ...MOCK_ASSET_INPUT,
        team_id: MOCK_TEAM.team_id,
      });
      expect(updateAsset).not.toHaveBeenCalled();
      expect(revalidate.assets).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Added asset successfully',
      });
    });

    test('returns error response when update fails', async () => {
      const errorMessage = 'Update failed';
      vi.mocked(updateAsset).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await upsertAsset(MOCK_ASSET.asset_id, MOCK_ASSET_INPUT);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(revalidate.assets).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test('returns error response when insert fails', async () => {
      const errorMessage = 'Insert failed';
      vi.mocked(insertAsset).mockRejectedValue(new Error(errorMessage));
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: errorMessage,
        constraint: null,
      });

      const result = await upsertAsset('', MOCK_ASSET_INPUT);

      expect(getDbErrorMessage).toHaveBeenCalled();
      expect(revalidate.assets).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: errorMessage,
      });
    });

    test('handles database constraint errors', async () => {
      const pgError = 'Unique constraint violation';
      vi.mocked(updateAsset).mockRejectedValue({
        code: '23505',
        detail: 'Duplicate key',
      });
      vi.mocked(getDbErrorMessage).mockReturnValue({
        message: pgError,
        constraint: 'unique_asset_name',
      });

      const result = await upsertAsset(MOCK_ASSET.asset_id, MOCK_ASSET_INPUT);

      expect(result).toEqual({
        success: false,
        message: pgError,
      });
    });
  });

  describe('removeAsset', () => {
    test('deletes asset successfully and revalidates cache', async () => {
      vi.mocked(deleteAsset).mockResolvedValue({
        ...mockResult,
        command: 'DELETE',
      });

      const result = await removeAsset(MOCK_ASSET.asset_id);

      expect(deleteAsset).toHaveBeenCalledWith(MOCK_ASSET.asset_id);
      expect(revalidate.assets).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Asset deleted successfully',
      });
    });

    test('returns error response when delete fails', async () => {
      vi.mocked(deleteAsset).mockRejectedValue(new Error('Delete failed'));

      const result = await removeAsset(MOCK_ASSET.asset_id);

      expect(deleteAsset).toHaveBeenCalledWith(MOCK_ASSET.asset_id);
      expect(revalidate.assets).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Failed to delete asset',
      });
    });

    test('handles non-error exceptions', async () => {
      vi.mocked(deleteAsset).mockRejectedValue('Unknown error');

      const result = await removeAsset(MOCK_ASSET.asset_id);

      expect(result).toEqual({
        success: false,
        message: 'Failed to delete asset',
      });
    });
  });
});
