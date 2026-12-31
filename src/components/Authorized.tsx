'use client';

/**
 * - `fallback`: rendered when not allowed (default `null`)
 * - `loading`: rendered while permissions resolve (no server session only)
 * - `actions`: array form, checked with every/some
 */

import { isUndefined } from 'es-toolkit';

import type { Action, Resource } from '@/utils/enum';

import usePermissions from '@/hooks/use-permissions';

type AuthorizedProps = Required<{
  resource: Resource;
  /** single action, or several */
  action: Action | Array<Action>;
  children: React.ReactNode;
}> &
  Partial<{
    /** when several actions are given: must the user have all of them or any? */
    mode: 'all' | 'any';
    /** rendered while permissions are still resolving (e.g., a Skeleton) */
    loading: React.ReactNode;
    /** rendered when the user lacks permissions */
    fallback: React.ReactNode;
  }>;

export default function Authorized({
  resource,
  action,
  children,
  mode = 'all',
  loading = null,
  fallback = null,
}: AuthorizedProps) {
  const { can, canAll, canAny, isLoading } = usePermissions();

  if (isLoading) return <>{loading}</>;

  const actions = Array.isArray(action) ? action : [action];
  const perms = actions.map((a) => `${resource}:${a}` as const);
  const [single] = actions;

  const allowed =
    actions.length === 0
      ? false
      : !isUndefined(single) && actions.length === 1
        ? can(resource, single)
        : mode === 'all'
          ? canAll(perms)
          : canAny(perms);

  return <>{allowed ? children : fallback}</>;
}
