'use server';

import { Resource } from '@/utils/enum';
import { hasPermissions } from '@/utils/permissions';

import { selectAuditLogs } from '@/db/audit';
import type { DateRange } from '@/types/common';

import { withResource } from './auth';

const auditLogs = withResource(Resource.AUDIT_LOGS);

/** Super admins read every row; captains their own team's. */
export const getAuditLogs = auditLogs(
  ['view'],
  async function list(user, range: DateRange) {
    const { isAdmin } = hasPermissions(user.role);
    return await selectAuditLogs(isAdmin ? null : [user.team_id], range);
  },
);
