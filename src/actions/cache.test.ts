import { revalidatePath, updateTag } from 'next/cache';

import { CACHE_TAG } from '@/utils/constants';

import { MOCK_USER } from '@/test/mocks/user';

import { revalidate } from './cache';

describe('revalidate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Cached entities (updateTag + revalidatePath)', () => {
    test.each([
      ['locations', '/locations', CACHE_TAG.LOCATIONS],
      ['rule', '/team-rule', CACHE_TAG.RULE],
      ['teams', '/teams', CACHE_TAG.OPPONENTS],
    ] as const)('revalidate %s() correctly', (method, path, tag) => {
      revalidate[method]();

      expect(revalidatePath).toHaveBeenCalledWith(path);
      expect(updateTag).toHaveBeenCalledExactlyOnceWith(tag);
    });
  });

  describe('Non-cached entities (revalidatePath only)', () => {
    test.each([
      ['accounts', '/accounts'],
      ['achievements', '/achievements'],
      ['assets', '/assets'],
      ['attendances', '/attendance'],
      ['documents', '/documents'],
      ['leagues', '/leagues'],
      ['matches', '/matches'],
      ['reports', '/reports'],
      ['roster', '/roster'],
      ['sessions', '/training'],
      ['templates', '/training/templates'],
    ] as const)('revalidate %s() correctly', (method, path) => {
      revalidate[method]();

      expect(revalidatePath).toHaveBeenCalledWith(path);
      expect(updateTag).not.toHaveBeenCalled();
    });

    test.each(['testResults', 'testTypes'] as const)(
      '%s() revalidates the whole periodic-testing layout',
      (method) => {
        revalidate[method]();

        expect(revalidatePath).toHaveBeenCalledWith(
          '/periodic-testing',
          'layout',
        );
        expect(updateTag).not.toHaveBeenCalled();
      },
    );

    test('testNotes() revalidates the player progression page', () => {
      revalidate.testNotes('player-1');

      expect(revalidatePath).toHaveBeenCalledWith(
        '/periodic-testing/progression/player-1',
      );
    });

    test('matchStats() revalidates every page showing a box score', () => {
      revalidate.matchStats();

      expect(revalidatePath).toHaveBeenCalledWith('/matches');
      expect(revalidatePath).toHaveBeenCalledWith('/matches/stats');
      expect(revalidatePath).toHaveBeenCalledWith('/performance/[id]', 'page');
      expect(updateTag).not.toHaveBeenCalled();
    });

    test('user() calls revalidatePath with the correct profile path', () => {
      revalidate.user(MOCK_USER.id);

      expect(revalidatePath).toHaveBeenCalledWith('/profile/' + MOCK_USER.id);
      expect(updateTag).not.toHaveBeenCalled();
    });
  });
});
