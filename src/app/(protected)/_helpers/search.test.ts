import {
  type IndexedEntry,
  indexEntry,
  matchEntry,
  normalize,
  rankPages,
  SEARCH_ENTRIES,
  searchTargets,
} from './search';
import { flattenItems, itemSegment, SIDEBAR_GROUP } from './utils';

/** Index an entry with hand-written labels, standing in for the messages */
const index = (id: string, title: string, description = '') => {
  const entry = SEARCH_ENTRIES.find((entry) => entry.id === id)!;
  return indexEntry(entry, {
    title,
    description,
    groupLabel: entry.groupKey.split('.').pop()!,
  });
};

const ids = (entries: Array<{ id: string }>) => entries.map(({ id }) => id);

describe('SEARCH_ENTRIES', () => {
  test('mirrors the enabled sidebar items, then the extra pages', () => {
    const sidebar = SIDEBAR_GROUP.flatMap(({ items }) =>
      flattenItems(items)
        .filter(({ disabled }) => !disabled)
        .map(itemSegment),
    );

    expect(ids(SEARCH_ENTRIES)).toEqual([...sidebar, 'add-result', 'profile']);
    expect(sidebar).toContain('documents');
    expect(sidebar).toEqual(
      expect.arrayContaining(['periodic-testing', 'progression', 'test-types']),
    );
  });

  test('takes sub-page paths, actions and namespaces from the sidebar', () => {
    expect(SEARCH_ENTRIES.find(({ id }) => id === 'progression')).toMatchObject(
      {
        path: '/periodic-testing/progression',
        resource: 'periodic-testing',
        action: 'view',
        namespace: 'periodicTesting.progression',
        groupKey: 'shell.sidebar.groups.training-games',
      },
    );
    expect(SEARCH_ENTRIES.find(({ id }) => id === 'test-types')).toMatchObject({
      path: '/periodic-testing/test-types',
      action: 'create',
      namespace: 'periodicTesting.testTypes',
    });
  });

  test('derives the message namespace and searchable flag from the sidebar', () => {
    expect(SEARCH_ENTRIES.find(({ id }) => id === 'team-rule')).toMatchObject({
      path: '/team-rule',
      namespace: 'teamRule',
      groupKey: 'shell.sidebar.groups.team',
      action: 'view',
      searchable: undefined,
    });
    expect(SEARCH_ENTRIES.find(({ id }) => id === 'roster')).toMatchObject({
      namespace: 'roster',
      groupKey: 'shell.sidebar.groups.team',
      searchable: true,
    });
  });

  test('labels the Administration pages with their folder', () => {
    expect(SEARCH_ENTRIES.find(({ id }) => id === 'accounts')).toMatchObject({
      path: '/accounts',
      groupKey: 'shell.nav.administration',
    });
  });
});

describe('matchEntry', () => {
  test.each([
    ['/roster', 'roster'],
    ['/roster/user-1', 'roster'],
    ['/periodic-testing', 'periodic-testing'],
    ['/periodic-testing/test-types', 'test-types'],
    ['/periodic-testing/progression/user-1', 'progression'],
    ['/profile/user-1', 'profile'],
  ])('matches %s to %s, preferring the longest path', (pathname, id) => {
    expect(matchEntry(pathname)?.id).toBe(id);
  });

  test.each(['/', '/docs', '/rosters'])('matches nothing for %s', (path) => {
    expect(matchEntry(path)).toBeUndefined();
  });
});

describe('normalize', () => {
  test('strips accents, đ, case and extra spaces', () => {
    expect(normalize('  Đội   Hình  Điểm danh ')).toBe('doi hinh diem danh');
  });
});

describe('indexEntry', () => {
  test('adds the labels, the normalized names and a haystack', () => {
    const entry = index('test-types', 'Bài kiểm tra', 'Quản lý');

    expect(entry).toMatchObject({
      id: 'test-types',
      title: 'Bài kiểm tra',
      names: ['bai kiem tra', 'test types'],
      haystack: 'bai kiem tra quan ly training-games bai kiem tra test types',
    });
  });
});

describe('rankPages', () => {
  const entries: Array<IndexedEntry> = [
    index('teams', 'Teams', 'Opponent teams'),
    index('training', 'Training Sessions', 'Schedule sessions'),
    index('test-types', 'Test Types', 'Configure tests'),
    index('roster', 'Đội hình', 'Xem đội hình'),
  ];

  test('ranks name prefixes, then word prefixes, then any other match', () => {
    // Names start with "te" for Teams and Test Types; Roster only matches
    // through its group key ("team")
    expect(ids(rankPages(entries, 'te'))).toEqual([
      'teams',
      'test-types',
      'roster',
    ]);
    // "Sessions" starts a word of Training Sessions; "chedule" sits mid-word
    expect(ids(rankPages(entries, 'se'))).toEqual(['training']);
    expect(ids(rankPages(entries, 'chedule'))).toEqual(['training']);
  });

  test('requires every word and ignores accents', () => {
    expect(ids(rankPages(entries, 'DOI hinh'))).toEqual(['roster']);
    expect(ids(rankPages(entries, 'doi zzz'))).toEqual([]);
  });

  test('matches the URL slug in any locale', () => {
    expect(ids(rankPages(entries, 'roster'))).toEqual(['roster']);
  });
});

describe('searchTargets', () => {
  const entries = [
    index('roster', 'Đội hình'),
    index('training', 'Training Sessions'),
    index('teams', 'Đội'),
    index('dashboard', 'Dashboard'),
    index('test-types', 'Test Types'),
  ];

  const targets = (query: string, limit?: number) =>
    searchTargets(entries, query, limit).map(
      ({ entry, term }) => `${entry.id}:${term}`,
    );

  test('scopes a query that starts with a page name to that page', () => {
    expect(targets('roster nguyen')).toEqual(['roster:nguyen']);
    expect(targets('test types  Văn An')).toEqual(['test-types:Văn An']);
  });

  test('lets the longest page name win', () => {
    expect(targets('đội hình nguyen')).toEqual(['roster:nguyen']);
    expect(targets('doi abc')).toEqual(['teams:abc']);
  });

  test('offers every searchable page when the query is only a page name', () => {
    expect(targets('đội hình')).toEqual([
      'roster:đội hình',
      'training:đội hình',
      'teams:đội hình',
      'test-types:đội hình',
    ]);
  });

  test('ignores a scope on a page that cannot be searched', () => {
    expect(targets('dashboard x', 2)).toEqual([
      'roster:dashboard x',
      'training:dashboard x',
    ]);
  });

  test('puts matching pages first and respects the limit', () => {
    expect(targets('types', 2)).toEqual(['test-types:types', 'roster:types']);
  });
});
