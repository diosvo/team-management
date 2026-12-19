import { NextResponse } from 'next/server';
import { subYears } from 'date-fns';

import { ApiGuard, AuditVerb, Resource } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import { recordSystemAudit } from '@/lib/audit';

import { deleteAuditLogs } from '@/db/audit';

/** Deletes audit rows older than 1 year, like the DB trigger. */
export const GET = apiRoute(ApiGuard.CRON, async () => {
  const deleted = await deleteAuditLogs(subYears(new Date(), 1));

  if (deleted > 0) {
    await recordSystemAudit({
      resource: Resource.AUDIT_LOGS,
      action: AuditVerb.PRUNE,
      changes: { deleted: [null, deleted] },
    });
  }

  return NextResponse.json({ deleted });
});
