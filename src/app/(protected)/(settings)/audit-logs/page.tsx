import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { loadAuditLogFilters } from '@/lib/nuqs';

import { getAuditLogs } from '@/actions/audit-log';

import AuditLogFilters from './_components/AuditLogFilters';
import AuditLogHeader from './_components/AuditLogHeader';
import AuditLogTable from './_components/AuditLogTable';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auditLogs.metadata');
  return { title: t('title'), description: t('description') };
}

export default async function AuditLogsPage(props: PageProps<'/audit-logs'>) {
  const { from, to } = await loadAuditLogFilters(props.searchParams);
  const logs = await getAuditLogs({ from, to });

  return (
    <>
      <AuditLogHeader />
      <AuditLogFilters logs={logs} />
      <AuditLogTable logs={logs} />
    </>
  );
}
