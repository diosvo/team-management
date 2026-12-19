import { NextResponse } from 'next/server';
import { subYears } from 'date-fns';

import { ApiGuard, AuditVerb, Resource } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import { recordSystemAudit } from '@/lib/audit';

import { deleteAuditLogs } from '@/db/audit';

/** Retention job: audit rows are kept for 1 year (the DB trigger agrees). */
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
