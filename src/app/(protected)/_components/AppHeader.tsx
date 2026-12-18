'use client';

import NextImage from 'next/image';
import { useTranslations } from 'next-intl';
import { Box, Grid, HStack, Image } from '@chakra-ui/react';

import HeaderLogo from '@/assets/images/header-logo.webp';

import AccountMenu from './AccountMenu';
import Breadcrumbs from './Breadcrumbs';
import GlobalSearch from './GlobalSearch';
import MobileSidebar from './MobileSidebar';

/**
 * Phones and tablets: menu, centred logo, actions.
 * Desktop: logo, breadcrumb trail, actions. Hidden items skip grid placement.
 */
export default function Header() {
  const t = useTranslations('shell.header');

  return (
    <Grid
      templateColumns={{ base: '1fr auto 1fr', lg: 'auto 1fr auto' }}
      alignItems="center"
      columnGap={{ base: 2, lg: 8 }}
      paddingBlock={2}
      paddingInline={4}
      borderBottom="1px solid"
      borderBottomColor="gray.200"
    >
      <Box hideFrom="lg">
        <MobileSidebar />
      </Box>

      <Image width={{ base: 36, lg: 44 }} alt={t('logoAlt')} asChild>
        <NextImage
          priority
          quality={100}
          placeholder="blur"
          src={HeaderLogo}
          alt={t('logoAlt')}
        />
      </Image>

      <Box hideBelow="lg" minWidth={0}>
        <Breadcrumbs />
      </Box>

      <HStack justifySelf="end" gap={{ base: 1, md: 3 }}>
        <GlobalSearch />
        <AccountMenu />
      </HStack>
    </Grid>
  );
}
