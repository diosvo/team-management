import type { AuditLogRow } from '@/types/audit';

type Actor = Pick<AuditLogRow, 'actor_id' | 'actor_name'>;

/** Actor filter value: a user id, or `system` */
export const SYSTEM_ACTOR = 'system';

export const actorKey = ({ actor_id }: Pick<Actor, 'actor_id'>) =>
  actor_id ?? SYSTEM_ACTOR;

/** "Me", the actor's name, their id once the account is gone, or "System" */
export function actorLabel(
  { actor_id, actor_name }: Actor,
  me: Nullish<string>,
  labels: { me: string; system: string },
) {
  if (!actor_id) return labels.system;
  if (actor_id === me) return labels.me;
  return actor_name ?? actor_id;
}
