import { unstable_cache } from 'next/cache';

import { CACHE_TAG } from '@/utils/constants';

import { cached } from './data-cache';

describe('cached', () => {
  test('caches under the tag its writes drop', async () => {
    const load = vi.fn().mockResolvedValue(['row']);

    await expect(cached(CACHE_TAG.RULE, load)('team-1')).resolves.toEqual([
      'row',
    ]);

    expect(load).toHaveBeenCalledWith('team-1');
    expect(unstable_cache).toHaveBeenLastCalledWith(load, ['team-rule'], {
      tags: ['team-rule'],
      revalidate: 300,
    });
  });

  test('lets a failed load through, so it is never cached', async () => {
    const load = vi.fn().mockRejectedValue(new Error('db down'));

    await expect(cached(CACHE_TAG.RULE, load)()).rejects.toThrow('db down');
  });
});
