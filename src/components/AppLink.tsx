'use client';

import NextLink, { type LinkProps as NextLinkProps } from 'next/link';
import { Link, type LinkProps } from '@chakra-ui/react';

export type AppLinkProps = Omit<LinkProps, 'href' | 'asChild'> & {
  href: NextLinkProps['href'];
  external?: boolean; // opens in a new tab
};

export default function AppLink({
  href,
  colorPalette = 'blue',
  external = false,
  children,
  onClick,
  ...props
}: AppLinkProps) {
  const _hover = {
    textDecoration: `${colorPalette} dotted underline`,
    textDecorationColor: colorPalette, // Chakra fades it on hover
  };

  return (
    <Link
      colorPalette={colorPalette}
      _hover={_hover}
      {...props}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.(event);
      }}
      asChild
    >
      <NextLink
        href={href}
        {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
      >
        {children}
      </NextLink>
    </Link>
  );
}
