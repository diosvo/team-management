'use client';

import {
  createContext,
  type Dispatch,
  type PropsWithChildren,
  type SetStateAction,
  use,
  useEffect,
  useMemo,
  useState,
} from 'react';

/** Name shown in place of a route's `[id]`. */
type Crumb = { id: string; name: string };

type BreadcrumbContextValue = {
  crumb: Nullable<Crumb>;
  setCrumb: Dispatch<SetStateAction<Nullable<Crumb>>>;
};

const BreadcrumbContext = createContext<Nullable<BreadcrumbContextValue>>(null);

export default function BreadcrumbProvider({ children }: PropsWithChildren) {
  const [crumb, setCrumb] = useState<Nullable<Crumb>>(null);
  const value = useMemo(() => ({ crumb, setCrumb }), [crumb]);

  return <BreadcrumbContext value={value}>{children}</BreadcrumbContext>;
}

/** The name set for `id`; `null` if none. */
export function useCrumbName() {
  const crumb = use(BreadcrumbContext)?.crumb;
  return (id: string) => (crumb?.id === id ? crumb.name : null);
}

/**
 * Names the `[id]` crumb while mounted; renders nothing.
 *
 * @example <BreadcrumbName id={user.id} name={user.name} />
 */
export function BreadcrumbName({ id, name }: Crumb) {
  const setCrumb = use(BreadcrumbContext)?.setCrumb;

  useEffect(() => {
    setCrumb?.({ id, name });
    return () => setCrumb?.(null);
  }, [id, name, setCrumb]);

  return null;
}
