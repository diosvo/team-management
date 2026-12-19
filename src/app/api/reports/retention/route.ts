import { NextResponse } from 'next/server';

import { ApiGuard, AuditVerb, Resource } from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import { recordSystemAudit } from '@/lib/audit';
import { deleteFile } from '@/lib/storage';

import { selectExpiredReports, updateExpiredReports } from '@/db/report';

export const maxDuration = 60; // in seconds

/**
 * Retention job: delete files of reports past their expiry and mark the rows
 * expired so they drop off the download list. File deletes run in parallel;
 * rows whose delete failed are left for the next run.
 */
export const GET = apiRoute(ApiGuard.CRON, async () => {
  const expired = await selectExpiredReports(new Date());

  const deletions = await Promise.allSettled(
    expired.map((report) => deleteFile(report.pathname!)),
  );
  const purged = expired
    .filter((_, index) => deletions[index]?.status === 'fulfilled')
    .map((report) => report.report_id);

  if (purged.length > 0) {
    await updateExpiredReports(purged);

    await Promise.all(
      expired
        .filter(({ report_id }) => purged.includes(report_id))
        .map(({ report_id, team_id }) =>
          recordSystemAudit({
            team_id,
            resource: Resource.REPORTS,
            action: AuditVerb.EXPIRE,
            target_id: report_id,
          }),
        ),
    );
  }

  return NextResponse.json({ purged: purged.length });
});
