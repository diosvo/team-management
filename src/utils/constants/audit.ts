import { AuditStatus } from '../enum';
import type { Selection } from '@/types/common';

export const SELECTABLE_AUDIT_STATUS = [
  AuditStatus.SUCCESS,
  AuditStatus.FORBIDDEN,
  AuditStatus.RATE_LIMITED,
] as const;
export const AUDIT_STATUS_SELECTION: Selection<string> = [
  { label: 'Success', value: AuditStatus.SUCCESS },
  { label: 'Denied', value: AuditStatus.FORBIDDEN },
  { label: 'Rate Limited', value: AuditStatus.RATE_LIMITED },
];

/**
 * Audit action prefix (`report_schedule` of `report_schedule.toggle`) → the
 * page it belongs to, as a `shell.nav` key. Covers both the resource an
 * `audited` write names and the permission resource a denied attempt names.
 * An unlisted prefix is its own group.
 */
export const AUDIT_ACTION_PAGE: Record<string, string> = {
  account: 'accounts',
  achievement: 'achievements',
  asset: 'assets',
  audit_log: 'audit-logs',
  document: 'documents',
  jersey_order: 'roster',
  league: 'leagues',
  location: 'locations',
  match: 'matches',
  report: 'reports',
  report_schedule: 'reports',
  session: 'training',
  session_template: 'training',
  team: 'teams',
  team_rule: 'team-rule',
  test_note: 'periodic-testing',
  test_result: 'periodic-testing',
};

/** Prefixes that are a part of their page, so their actions name it */
export const AUDIT_ACTION_SUBJECTS: ReadonlyArray<string> = [
  'jersey_order',
  'report_schedule',
  'session_template',
  'test_note',
  'test_result',
];

/** Sign-in events live here, not in `audit_log` */
export const BETTER_AUTH_DASHBOARD_URL = 'https://dash.better-auth.com';

/** Newest rows shown at once */
export const AUDIT_LOG_LIMIT = 1000;
