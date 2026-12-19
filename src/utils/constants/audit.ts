import type { Selection } from '@/types/common';

import { AuditStatus, AuditSubject, Resource } from '../enum';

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

/** Maps each audit subject to its page. */
export const AUDIT_SUBJECT_PAGE: Record<AuditSubject, Resource> = {
  [AuditSubject.JERSEY_ORDER]: Resource.ROSTER,
  [AuditSubject.REPORT_SCHEDULE]: Resource.REPORTS,
  [AuditSubject.SESSION_TEMPLATE]: Resource.TRAINING,
  [AuditSubject.TEST_NOTE]: Resource.PERIODIC_TESTING,
  [AuditSubject.TEST_RESULT]: Resource.PERIODIC_TESTING,
  [AuditSubject.TEST_TYPE]: Resource.PERIODIC_TESTING,
};

/** Newest rows shown at once */
export const AUDIT_LOG_LIMIT = 1000;
/** Never kept in `changes` */
export const AUDIT_SECRET_FIELD = /password|token|secret|hash|otp/i;
/** Change on every write */
export const AUDIT_IGNORED_FIELDS = new Set(['created_at', 'updated_at']);

/** Sign-in events live here, not in `audit_log` */
export const BETTER_AUTH_DASHBOARD_URL = 'https://dash.better-auth.com';
