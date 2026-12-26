import { analyze, needsBan, toPriority } from './analysis';
import { groupTimeline } from './Compare';
import { formatBanEnd } from './format';
import { DEFAULT_LEVELS, filterIps, type Filters, findUrl } from './search';
import type { Report, SiteSummary, SuspectIp } from './types';

const NOW = 1_798_273_889;
const DAY = 24 * 60 * 60;

const createFilters = (filters: Partial<Filters> = {}): Filters => ({
  q: '',
  level: DEFAULT_LEVELS,
  site: [],
  show: [],
  ...filters,
});

const createRow = (row: Partial<SuspectIp> = {}): SuspectIp => ({
  ip: '91.92.40.25',
  score: 95,
  level: 'high',
  reasons: ['26 requests to probe URLs'],
  code: 'NL',
  requests: { intro: 104 },
  first: NOW - 100,
  last: NOW - 50,
  bannedUntil: null,
  burst: 104,
  burstAt: NOW - 60,
  signedIn: false,
  shared: false,
  rejectedPosts: 0,
  agents: ['curl/8'],
  urls: ['/', '/.env'],
  paths: [],
  pathCount: 2,
  ...row,
});

const site: SiteSummary = {
  requests: 100,
  visitors: 10,
  ips: 10,
  flaggedIps: 1,
  flaggedRequests: 20,
  probes: 5,
  errors4: 0,
  errors5: 0,
  failedSignIns: 0,
  countries: [],
};

const createReport = (report: Partial<Report> = {}): Report => ({
  window: '7d',
  updated: NOW,
  banned: [],
  jailCommand: 'jail',
  jailWatchesIntro: false,
  timeline: [],
  sites: { portal: site, intro: { ...site, flaggedRequests: 70 } },
  alerts: [],
  ips: [createRow()],
  ...report,
});

const search = (filters: Partial<Filters>) =>
  filterIps(
    [
      createRow(),
      createRow({
        ip: '1.2.3.4',
        code: 'VN',
        level: 'medium',
        requests: { portal: 3 },
        urls: ['/login'],
        last: NOW - 2 * DAY,
        bannedUntil: NOW + 10,
        rejectedPosts: 5,
      }),
      createRow({ ip: '5.6.7.8', level: 'low', urls: [] }),
    ],
    createFilters(filters),
    NOW,
  ).map(({ ip }) => ip);

describe('filterIps', () => {
  test.each([
    ['', ['91.92.40.25', '1.2.3.4']],
    ['91.92', ['91.92.40.25']],
    ['viet nam', ['1.2.3.4']],
    ['Việt Nam', ['1.2.3.4']],
    ['netherlands', ['91.92.40.25']],
    ['ha lan .env', ['91.92.40.25']],
    ['intro', ['91.92.40.25']],
    ['CURL login', ['1.2.3.4']],
    ['ha lan login', []],
  ])('search %j', (q, expected) => {
    expect(search({ q })).toEqual(expected);
  });

  test('a country name matches as a whole, not inside URLs', () => {
    const rows = [
      createRow(),
      createRow({
        ip: '1.1.1.1',
        code: 'IL',
        urls: ['/shared/plan'],
      }),
    ];
    const filters = createFilters({ q: 'Hà Lan' });
    expect(filterIps(rows, filters, NOW).map(({ ip }) => ip)).toEqual([
      '91.92.40.25',
    ]);
  });

  test.each<[Partial<Filters>, Array<string>]>([
    [{ level: ['high'] }, ['91.92.40.25']],
    [{ level: [] }, ['91.92.40.25', '1.2.3.4', '5.6.7.8']],
    [{ site: ['portal'] }, ['1.2.3.4']],
    [{ show: ['recent'] }, ['91.92.40.25']],
    [{ show: ['banned'] }, ['1.2.3.4']],
    [{ show: ['unbanned'] }, ['91.92.40.25']],
    [{ show: ['posts'] }, ['1.2.3.4']],
  ])('filter %j', (filters, expected) => {
    expect(search(filters)).toEqual(expected);
  });
});

test('findUrl returns the URL that matched', () => {
  expect(findUrl(createRow(), ['.env'])).toBe('/.env');
  expect(findUrl(createRow(), ['/'])).toBeNull();
});

describe('analyze', () => {
  test('names the site, the worst scan and the next step', () => {
    const { status, points, action } = analyze(createReport());
    expect(status).toBe('watch');
    expect(points.join('\n')).toContain('Intro is probed more: 70%');
    expect(points.join('\n')).toContain(
      '91.92.40.25 (Netherlands), 104 reqs / 1 min',
    );
    expect(action).toContain('fail2ban');
  });

  test('is safe when every dangerous IP is banned', () => {
    const ips = [createRow({ bannedUntil: NOW + 10 })];
    const result = analyze(createReport({ ips, jailWatchesIntro: true }));
    expect(result).toMatchObject({ status: 'safe', action: null });
  });

  test('puts red alerts first', () => {
    const alerts = [{ ip: '1.2.3.4', text: 'x' }];
    const result = analyze(createReport({ alerts }));
    expect(result.status).toBe('danger');
    expect(result.points.join()).not.toContain('no unusual sign-ins');
  });

  test('works without any suspicious IP', () => {
    const quiet = { ...site, flaggedIps: 0, flaggedRequests: 0 };
    const result = analyze(
      createReport({ ips: [], sites: { portal: quiet, intro: quiet } }),
    );
    expect(result.status).toBe('safe');
    expect(result.points).toHaveLength(2);
  });
});

test('formatBanEnd names a permanent ban', () => {
  expect(formatBanEnd(NOW)).toBe('until 15:31:29 26/12/2026');
  // 9999-12-31 23:59:59, as fail2ban prints it.
  expect(formatBanEnd(253_402_300_799)).toBe('forever');
});

describe('needsBan', () => {
  test.each<[string, Partial<SuspectIp>, Partial<Report>, boolean]>([
    ['high risk, recent, not banned', {}, {}, true],
    ['ban has ended', { bannedUntil: NOW - 1 }, {}, true],
    ['already banned', { bannedUntil: NOW + 10 }, {}, false],
    ['medium risk', { level: 'medium' }, {}, false],
    ['seen 6 days ago', { last: NOW - 6 * DAY }, {}, true],
    ['gone for 7 days', { last: NOW - 7 * DAY }, {}, false],
    ['a member', { signedIn: true }, {}, false],
    ['a shared address', { shared: true }, {}, false],
    ['not a plain IP', { ip: 'fe80::1%$(x)' }, {}, false],
    ['fail2ban not read', {}, { banned: null }, false],
  ])('%s', (_, row, report, expected) => {
    const suspect = createRow(row);
    const full = createReport({ ips: [suspect], ...report });
    expect(needsBan(suspect, full)).toBe(expected);
    expect(analyze(full).toBan).toHaveLength(expected ? 1 : 0);
  });
});

test('toPriority puts unbanned IPs first, then high, medium and low risk', () => {
  const report = createReport();
  const banned = { bannedUntil: NOW + 10 };
  const rows = [
    createRow({ ip: 'banned medium', level: 'medium', score: 50, ...banned }),
    createRow({ ip: 'banned high', score: 100, ...banned }),
    createRow({ ip: 'low', level: 'low', score: 10 }),
    createRow({ ip: 'medium', level: 'medium', score: 40 }),
    createRow({ ip: 'high, shared', score: 100, shared: true }),
    createRow({ ip: '2.2.2.2', score: 70 }),
    createRow({ ip: '3.3.3.3', score: 90 }),
  ];
  const sorted = rows.sort(
    (a, b) => toPriority(b, report) - toPriority(a, report),
  );
  expect(sorted.map(({ ip }) => ip)).toEqual([
    '3.3.3.3',
    '2.2.2.2',
    'high, shared',
    'medium',
    'low',
    'banned high',
    'banned medium',
  ]);
});

test('groupTimeline sums per day for long windows, with quiet days as 0', () => {
  const point = (at: number) => ({ at, portal: 1, intro: 2 });
  const groups = groupTimeline({
    timeline: [point(NOW - 3 * DAY), point(NOW - 60), point(NOW)],
  });
  expect(groups).toEqual([
    { label: '23/12', portal: 1, intro: 2 },
    { label: '24/12', portal: 0, intro: 0 },
    { label: '25/12', portal: 0, intro: 0 },
    { label: '26/12', portal: 2, intro: 4 },
  ]);
  expect(groupTimeline({ timeline: [point(NOW)] })[0]?.label).toBe('15:31');
  expect(groupTimeline({ timeline: [point(NOW - 7200), point(NOW)] })).toEqual([
    { label: '13:31', portal: 1, intro: 2 },
    { label: '14:31', portal: 0, intro: 0 },
    { label: '15:31', portal: 1, intro: 2 },
  ]);
  expect(groupTimeline({ timeline: [] })).toEqual([]);
});
