import { AuditStatus } from '@/utils/enum';

import type { ActionLabels } from '@/app/(protected)/(settings)/audit-logs/_helpers/actions';
import type { AuditLogRow } from '@/types/audit';

import { MOCK_LOCATION } from './location';
import { MOCK_TEAM } from './team';
import { MOCK_USER } from './user';

export const MOCK_AUDIT_RANGE = { from: '2026-12-01', to: '2026-12-31' };

/** A successful delete by a member, with one changed field */
export const MOCK_AUDIT_LOG: AuditLogRow = {
  audit_id: 'a-1',
  team_id: MOCK_TEAM.team_id,
  team_name: MOCK_TEAM.name,
  actor_id: MOCK_USER.id,
  actor_name: MOCK_USER.name,
  actor_type: 'user',
  actor_role: MOCK_USER.role,
  actor_is_captain: false,
  action: 'matches.delete',
  target_id: MOCK_LOCATION.location_id,
  changes: { venue: ['Court A', null] },
  status: AuditStatus.SUCCESS,
  reason: null,
  rule_version: null,
  ip: null,
  occurred_at: new Date('2026-12-15T09:00:00Z'),
};

/** A denied create by a system job: no record, nothing changed */
export const MOCK_AUDIT_LOG_DENIED: AuditLogRow = {
  ...MOCK_AUDIT_LOG,
  audit_id: 'a-2',
  actor_id: null,
  actor_name: null,
  action: 'roster.create',
  target_id: null,
  changes: null,
  status: AuditStatus.FORBIDDEN,
};

/**
 * Four changed fields: a partial text change, a value cleared, one set, and
 * one swapped whole
 */
export const MOCK_AUDIT_CHANGES: NonNullable<AuditLogRow['changes']> = {
  note: ['Be on time', 'Be early'],
  venue: ['Court A', null],
  quantity: [null, 2],
  acquired_date: ['2026-01-01', '2026-02-01'],
};

/** Who did what, as the filters read the rows */
export const MOCK_AUDIT_FILTER_LOGS = [
  {
    actor_id: MOCK_USER.id,
    actor_name: MOCK_USER.name,
    action: 'matches.delete',
  },
  { actor_id: null, actor_name: null, action: 'reports.run' },
  // A deleted member keeps their id
  { actor_id: 'u-gone', actor_name: null, action: 'matches.delete' },
] as Array<AuditLogRow>;

/** Labels that show which part each name came from */
export const MOCK_ACTION_LABELS: ActionLabels = {
  page: (key) => `[${key}]`,
  subject: (prefix) => `<${prefix}>`,
  verb: (verb) => verb.toUpperCase(),
};
