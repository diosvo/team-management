import { buildPredicate } from '@/utils/filters';

import type { AuditLogRow } from '@/types/audit';

import { actorKey } from './actor';

type AuditLogQuery = {
  q: string;
  actor: Array<string>;
  action: Array<string>;
  status: Array<string>;
};

/** Rows the table shows; the filters count with it too. */
export function auditLogPredicate({ q, actor, action, status }: AuditLogQuery) {
  const matches = buildPredicate<AuditLogRow>({
    // Who, page and action have their own filters
    search: { query: q, fields: [(item) => item.target_id ?? ''] },
    match: { status, action },
  });
  return (item: AuditLogRow) =>
    matches(item) && (actor.length === 0 || actor.includes(actorKey(item)));
}
