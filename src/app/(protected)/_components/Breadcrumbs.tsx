'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Breadcrumb } from '@chakra-ui/react';

import { useCrumbName } from '@/providers/breadcrumb';

import { navLabel } from '../_helpers/utils';

/**
 * Trail of the current path.
 * - `[id]` segments show the name set by `BreadcrumbName`, hidden if none.
 * - The last visible crumb is the current page.
 */
export default function Breadcrumbs() {
  const pathname = usePathname();
  const params = useParams();
  const crumbName = useCrumbName();
  const t = useTranslations('shell.nav');

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const ids = Object.values(params).flat();
  const crumbs = segments
    .map((segment, index) => ({
      label: ids.includes(segment) ? crumbName(segment) : navLabel(t, segment),
      href: `/${segments.slice(0, index + 1).join('/')}`,
    }))
    .filter(({ label }) => label);

  return (
    <Breadcrumb.Root minWidth={0}>
      <Breadcrumb.List>
        {crumbs.map(({ label, href }, index) => (
          <Fragment key={href}>
            {index > 0 && <Breadcrumb.Separator />}
            <Breadcrumb.Item>
              {index === crumbs.length - 1 ? (
                <Breadcrumb.CurrentLink display="block" maxWidth="xs" truncate>
                  {label}
                </Breadcrumb.CurrentLink>
              ) : (
                <Breadcrumb.Link asChild>
                  <Link href={href}>{label}</Link>
                </Breadcrumb.Link>
              )}
            </Breadcrumb.Item>
          </Fragment>
        ))}
      </Breadcrumb.List>
    </Breadcrumb.Root>
  );
}
