import {
  formatCount,
  formatDateTime,
  formatNumber,
  SITE_KEYS,
  SITES,
  toCountryName,
  toPercent,
} from './format';
import type { Report, SuspectIp } from './types';

const DAY = 24 * 60 * 60;
/** How many days after its last request an IP is still worth banning. */
const BAN_DAYS = 7;

/** Shown on the page; `needsBan` checks the same. */
export const BAN_RULES = [
  'high risk',
  `seen in the last ${BAN_DAYS} days`,
  'never signed in',
  'not a shared Cloudflare IP',
];

export type Analysis = {
  status: 'safe' | 'watch' | 'danger';
  title: string;
  points: Array<string>;
  /** IPs worth banning now. */
  toBan: Array<SuspectIp>;
  /** What else to do next; `null` if nothing. */
  action: string | null;
};

export const isBanned = (row: SuspectIp, now: number) =>
  row.bannedUntil !== null && row.bannedUntil > now;
export const isRecent = (row: SuspectIp, now: number) => now - row.last < DAY;

const isThreat = (row: SuspectIp, now: number) =>
  row.level === 'high' &&
  now - row.last < BAN_DAYS * DAY &&
  !row.signedIn &&
  !row.shared &&
  !isBanned(row, now);

/** Follows `BAN_RULES`, once the current bans are known. */
export const needsBan = (row: SuspectIp, report: Report) =>
  report.banned !== null &&
  // The IP ends up in a shell command.
  /^[\da-f.:]+$/i.test(row.ip) &&
  isThreat(row, report.updated);

const LEVEL_ORDER = { low: 0, medium: 1, high: 2 };

/** Number for sorting: unbanned IPs first, then by risk level, Ban button and score. */
export const toPriority = (row: SuspectIp, report: Report) =>
  (isBanned(row, report.updated) ? 0 : 10_000) +
  LEVEL_ORDER[row.level] * 1000 +
  (needsBan(row, report) ? 500 : 0) +
  row.score;

const describeSites = (report: Report) => {
  const shares = SITE_KEYS.map((site) => {
    const { flaggedIps, flaggedRequests, requests } = report.sites[site];
    return {
      name: SITES[site].label,
      ips: flaggedIps,
      share: toPercent(flaggedRequests, requests),
    };
  }).sort((a, b) => b.share - a.share);
  const [most, other] = shares;
  if (!most?.ips || !other) return null;
  return `${most.name} is probed more: ${most.share}% of its requests come from ${formatCount(most.ips, 'suspicious IP')}. ${other.name}: ${other.share}%.`;
};

const describeWorstScan = (rows: Array<SuspectIp>) => {
  const worst = [...rows].sort((a, b) => b.burst - a.burst)[0];
  if (!worst) return null;
  return `Biggest scan: ${worst.ip}${worst.code ? ` (${toCountryName(worst.code)})` : ''}, ${formatNumber(worst.burst)} reqs / 1 min, at ${formatDateTime(worst.burstAt)}.`;
};

/** Sums the report up in a verdict, a few facts and what to do next. */
export const analyze = (report: Report): Analysis => {
  const { alerts, banned, ips, updated } = report;
  const flagged = ips.filter((row) => row.level !== 'low');
  const recent = flagged.filter((row) => isRecent(row, updated));
  const recentHigh = recent.filter((row) => row.level === 'high');
  const toBan = ips.filter((row) => needsBan(row, report));
  const facts = [
    describeSites(report),
    describeWorstScan(flagged),
    `Last 24 hours: ${formatCount(recent.length, 'suspicious IP')}, ${recentHigh.length} high risk.`,
  ].filter((fact) => fact !== null);

  if (alerts.length) {
    return {
      status: 'danger',
      title: `Act now: ${formatCount(alerts.length, 'red alert')}`,
      points: facts,
      toBan,
      action: 'Check each red alert below first.',
    };
  }

  const isProbed = flagged.some((row) => isThreat(row, updated));
  const introIsOpen =
    banned !== null &&
    !report.jailWatchesIntro &&
    flagged.some((row) => row.requests.intro);
  return {
    status: isProbed ? 'watch' : 'safe',
    title: `${isProbed ? 'Being probed' : 'All good'}, no sign of a break-in`,
    points: ['No probe URL returned content, no unusual sign-ins.', ...facts],
    toBan,
    action: introIsOpen
      ? 'Let fail2ban watch the Intro log too; it only watches Portal now.'
      : null,
  };
};
