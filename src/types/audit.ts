import type { selectAuditLogs } from '@/db/audit';

/** An audit row as the viewer shows it */
export type AuditLogRow = Awaited<ReturnType<typeof selectAuditLogs>>[number];
