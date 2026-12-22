import {
  deleteFile,
  getFile,
  ImageValidationError,
  uploadImage,
} from '@/lib/storage';

import { revalidate } from '@/actions/cache';
import { countTeamMatches } from '@/db/match';
import { getDbErrorMessage } from '@/db/pg-error';
import { deleteTeam, insertTeam, selectTeams, updateTeam } from '@/db/team';
import type { UpsertTeamSchemaValues } from '@/schemas/team';
import {
  mockWithAuth,
  mockWithResource,
  mockWithResourceAction,
} from '@/test/mocks/auth';
import { MOCK_AWAY_TEAM } from '@/test/mocks/team';

import { getLogo, getTeams, removeTeam, uploadLogo, upsertTeam } from './team';

vi.mock('./auth', () => ({
  withAuth: mockWithAuth,
  withResource: mockWithResource,
}));

vi.mock('@/db/team', () => ({
  selectTeam: vi.fn(),
  selectTeams: vi.fn(),
  insertTeam: vi.fn(),
  updateTeam: vi.fn(),
  deleteTeam: vi.fn(),
}));

vi.mock('@/db/match', () => ({
  countTeamMatches: vi.fn(),
}));

vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/storage')>()),
  getFile: vi.fn(),
  uploadImage: vi.fn(),
  deleteFile: vi.fn(),
}));

vi.mock('@/db/pg-error', () => ({
  getDbErrorMessage: vi.fn(),
}));

vi.mock('@/actions/cache', () => ({
  revalidate: {
    teams: vi.fn(),
  },
}));

const TEAM_INPUT: UpsertTeamSchemaValues = {
  name: MOCK_AWAY_TEAM.name,
  email: MOCK_AWAY_TEAM.email,
  establish_year: MOCK_AWAY_TEAM.establish_year,
};

describe('permissions', () => {
  test('scopes to the teams resource', () => {
    expect(mockWithResource).toHaveBeenCalledWith('teams');
  });

  test('getTeams is wrapped with withAuth', () => {
    expect(mockWithAuth).toHaveBeenCalledWith(selectTeams);
  });

  test('upsertTeam requires create and edit actions', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['create', 'edit'],
      expect.objectContaining({ name: 'upsert' }),
    );
  });

  test('removeTeam requires delete action', () => {
    expect(mockWithResourceAction).toHaveBeenCalledWith(
      ['delete'],
      expect.objectContaining({ name: 'remove' }),
    );
  });
});

describe('Team Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getTeams', () => {
    test('returns teams from selectTeams', async () => {
      vi.mocked(selectTeams).mockResolvedValue([MOCK_AWAY_TEAM]);

      const result = await getTeams();

      expect(result).toEqual([MOCK_AWAY_TEAM]);
    });

    test('returns empty array when selectTeams returns empty array', async () => {
      vi.mocked(selectTeams).mockResolvedValue([]);

      const result = await getTeams();
      expect(result).toEqual([]);
    });
  });

  describe('upsertTeam', () => {
    test('refuses invalid values without saving', async () => {
      const result = await upsertTeam('', { ...TEAM_INPUT, name: '' });

      expect(insertTeam).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Some values aren’t valid. Check them and try again.',
      });
    });

    test('drops fields outside the form', async () => {
      await upsertTeam(MOCK_AWAY_TEAM.team_id, MOCK_AWAY_TEAM);

      expect(updateTeam).toHaveBeenCalledWith(
        MOCK_AWAY_TEAM.team_id,
        TEAM_INPUT,
      );
    });

    test('inserts a new team when no id is provided', async () => {
      vi.mocked(insertTeam).mockResolvedValue({
        team_id: MOCK_AWAY_TEAM.team_id,
      });

      const result = await upsertTeam('', TEAM_INPUT);

      expect(insertTeam).toHaveBeenCalledWith(TEAM_INPUT);
      expect(updateTeam).not.toHaveBeenCalled();
      expect(revalidate.teams).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Added team successfully',
      });
    });

    test('updates an existing team when an id is provided', async () => {
      const result = await upsertTeam(MOCK_AWAY_TEAM.team_id, TEAM_INPUT);

      expect(updateTeam).toHaveBeenCalledWith(
        MOCK_AWAY_TEAM.team_id,
        TEAM_INPUT,
      );
      expect(insertTeam).not.toHaveBeenCalled();
      expect(revalidate.teams).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Updated team successfully',
      });
    });

    test('returns an error when the db operation fails', async () => {
      const message = 'Email already exists';
      vi.mocked(insertTeam).mockRejectedValue(new Error(message));
      vi.mocked(getDbErrorMessage).mockReturnValue({ message } as ReturnType<
        typeof getDbErrorMessage
      >);

      const result = await upsertTeam('', TEAM_INPUT);

      expect(revalidate.teams).not.toHaveBeenCalled();
      expect(result).toEqual({ success: false, message });
    });
  });

  describe('uploadLogo', () => {
    const file = new File(['logo'], 'logo.png', { type: 'image/png' });

    test('uploads a new logo and cleans up the previous one', async () => {
      vi.mocked(uploadImage).mockResolvedValue({
        pathname: 'teams/hcm-new.webp',
      });

      const result = await uploadLogo(
        MOCK_AWAY_TEAM.team_id,
        MOCK_AWAY_TEAM.image,
        file,
      );

      expect(uploadImage).toHaveBeenCalledWith(
        `teams/${MOCK_AWAY_TEAM.team_id}`,
        file,
      );
      expect(updateTeam).toHaveBeenCalledWith(MOCK_AWAY_TEAM.team_id, {
        image: 'teams/hcm-new.webp',
      });
      // The previous pathname is removed, never the freshly uploaded File.
      expect(deleteFile).toHaveBeenCalledWith(MOCK_AWAY_TEAM.image);
      expect(deleteFile).not.toHaveBeenCalledWith(file);
      expect(revalidate.teams).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Uploaded logo successfully',
        data: { image: 'teams/hcm-new.webp' },
      });
    });

    test('does not delete anything when there is no previous logo', async () => {
      vi.mocked(uploadImage).mockResolvedValue({
        pathname: 'teams/hcm-new.webp',
      });

      const result = await uploadLogo(MOCK_AWAY_TEAM.team_id, null, file);

      expect(deleteFile).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test('returns a translated error when the image is too large', async () => {
      vi.mocked(uploadImage).mockRejectedValue(
        new ImageValidationError('imageTooLarge'),
      );

      const result = await uploadLogo(MOCK_AWAY_TEAM.team_id, null, file);

      expect(updateTeam).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Image must be smaller than 10 MB',
      });
    });

    test('returns an error when the upload fails', async () => {
      vi.mocked(uploadImage).mockRejectedValue(new Error('upload failed'));
      vi.mocked(getDbErrorMessage).mockReturnValueOnce({
        message: 'db error',
      } as never);

      const result = await uploadLogo(MOCK_AWAY_TEAM.team_id, null, file);

      expect(result).toEqual({ success: false, message: 'db error' });
    });
  });

  describe('getLogo', () => {
    test('returns null when there is no image', async () => {
      const result = await getLogo(undefined);

      expect(result).toBeNull();
      expect(getFile).not.toHaveBeenCalled();
    });

    test('returns the fetched file for the given image', async () => {
      vi.mocked(getFile).mockResolvedValue('data:image/png;base64,abc');

      const result = await getLogo('teams/hcm.png');

      expect(getFile).toHaveBeenCalledWith('teams/hcm.png');
      expect(result).toBe('data:image/png;base64,abc');
    });
  });

  describe('removeTeam', () => {
    beforeEach(() => {
      vi.mocked(countTeamMatches).mockResolvedValue(0);
    });

    test('deletes a team and revalidates', async () => {
      const result = await removeTeam(MOCK_AWAY_TEAM.team_id);

      expect(deleteTeam).toHaveBeenCalledWith(MOCK_AWAY_TEAM.team_id);
      expect(revalidate.teams).toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        message: 'Deleted team successfully',
      });
    });

    test('refuses to delete a team that has match history', async () => {
      vi.mocked(countTeamMatches).mockResolvedValue(3);

      const result = await removeTeam(MOCK_AWAY_TEAM.team_id);

      expect(deleteTeam).not.toHaveBeenCalled();
      expect(revalidate.teams).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message:
          'This team appears in 3 match(es). Delete those matches first, or keep the team to preserve the record.',
      });
    });

    test('returns an error when the db operation fails', async () => {
      vi.mocked(deleteTeam).mockRejectedValue(new Error('boom'));

      const result = await removeTeam(MOCK_AWAY_TEAM.team_id);

      expect(revalidate.teams).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        message: 'Email already exists',
      });
    });
  });
});
