'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Breadcrumb } from '@chakra-ui/react';

import { navLabel } from '../_helpers/utils';

/**
 * Segments that have no index route of their own, so they should be rendered
 * as plain text instead of a link
 *
 * @example `/profile` only exists as `/profile/[id]`, `/performance` as `/performance/[id]`
 */
const NON_NAVIGABLE_SEGMENTS = new Set<string>(['performance', 'profile']);

type BreadcrumbsProps = {
  /** Mobile header: only the parent and current page, on one truncated line */
  compact?: boolean;
};

export default function Breadcrumbs({ compact = false }: BreadcrumbsProps) {
  const pathname = usePathname();
  const t = useTranslations('shell.nav');

  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const crumbs = segments
    .map((segment, index) => ({
      segment,
      label: navLabel(t, segment),
      href: `/${segments.slice(0, index + 1).join('/')}`,
      isLast: index === segments.length - 1,
    }))
    .slice(compact ? -2 : 0);

  return (
    <Breadcrumb.Root size={compact ? 'sm' : 'md'} minWidth={0}>
      <Breadcrumb.List flexWrap={compact ? 'nowrap' : undefined}>
        {crumbs.map(({ segment, label, href, isLast }) => {
          const isLink = !isLast && !NON_NAVIGABLE_SEGMENTS.has(segment);

          return (
            <Fragment key={href}>
              <Breadcrumb.Item
                minWidth={compact && isLast ? 0 : undefined}
                flexShrink={compact && !isLast ? 0 : undefined}
              >
                {isLink ? (
                  <Breadcrumb.Link asChild>
                    <Link href={href}>{label}</Link>
                  </Breadcrumb.Link>
                ) : isLast ? (
                  <Breadcrumb.CurrentLink truncate={compact}>
                    {label}
                  </Breadcrumb.CurrentLink>
                ) : (
                  label
                )}
              </Breadcrumb.Item>
              {!isLast && <Breadcrumb.Separator />}
            </Fragment>
          );
        })}
      </Breadcrumb.List>
    </Breadcrumb.Root>
  );
}
