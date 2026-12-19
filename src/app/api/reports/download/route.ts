import { NextResponse } from 'next/server';

import {
  ApiGuard,
  AuditVerb,
  ReportStatus,
  Resource,
  UserRole,
} from '@/utils/enum';

import { apiRoute } from '@/lib/api-route';
import { recordAudit } from '@/lib/audit';
import { getFileBytes } from '@/lib/storage';

import { selectReportById } from '@/db/report';

export const GET = apiRoute(ApiGuard.SESSION, async (req, { user }) => {
  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Missing report id' }, { status: 400 });
  }

  const report = await selectReportById(id);

  if (!report || !report.pathname || report.status === ReportStatus.EXPIRED) {
    return NextResponse.json(
      { error: 'Report not found or no longer available' },
      { status: 404 },
    );
  }

  const isAdmin = user.role === UserRole.SUPER_ADMIN;
  if (!isAdmin && report.team_id !== user.team_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const bytes = await getFileBytes(report.pathname);
  if (!bytes) {
    return NextResponse.json(
      { error: 'Report file could not be read' },
      { status: 404 },
    );
  }

  await recordAudit(user, {
    resource: Resource.REPORTS,
    action: AuditVerb.DOWNLOAD,
    target_id: id,
  });

  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename=${report.filename ?? 'report.pdf'}`,
    },
  });
});
