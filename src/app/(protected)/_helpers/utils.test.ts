import { createTranslator } from 'next-intl';

import { MESSAGES } from '@/test/utilities';

import { activeNavPath, getYearsActive, navLabel } from './utils';

describe('getYearsActive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-18T10:00:00'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test.each([
    ['en', 'over 2 years'],
    ['vi', 'hơn 2 năm'],
  ] as const)(
    'counts the years since the club was founded in %s',
    (locale, text) => {
      expect(getYearsActive(locale)).toBe(text);
    },
  );
});

describe('navLabel', () => {
  const t = (locale: 'en' | 'vi') =>
    createTranslator({
      locale,
      messages: MESSAGES[locale],
      namespace: 'shell.nav',
    });

  test.each([
    ['en', 'periodic-testing', 'Periodic Testing'],
    ['vi', 'periodic-testing', 'Kiểm tra định kỳ'],
    ['vi', 'roster', 'Đội hình'],
  ] as const)('labels a known segment in %s', (locale, segment, label) => {
    expect(navLabel(t(locale), segment)).toBe(label);
  });

  test('falls back to the title-cased segment for ids', () => {
    expect(navLabel(t('vi'), 'user-041')).toBe('User 041');
  });
});

describe('activeNavPath', () => {
  const paths = [
    '/dashboard',
    '/periodic-testing',
    '/periodic-testing/progression',
    '/periodic-testing/test-types',
  ];

  test.each([
    ['/dashboard', '/dashboard'],
    ['/periodic-testing', '/periodic-testing'],
    ['/periodic-testing/add-result', '/periodic-testing'],
    ['/periodic-testing/progression', '/periodic-testing/progression'],
    ['/periodic-testing/progression/user-1', '/periodic-testing/progression'],
  ])('maps %s to %s, preferring the longest path', (pathname, expected) => {
    expect(activeNavPath(pathname, paths)).toBe(expected);
  });

  test.each(['/', '/periodic-testings', '/profile/user-1'])(
    'matches nothing for %s',
    (pathname) => {
      expect(activeNavPath(pathname, paths)).toBeUndefined();
    },
  );
});
