'use client';

import NextImage from 'next/image';
import { useTranslations } from 'next-intl';
import { Box, HStack, Image } from '@chakra-ui/react';

import HeaderLogo from '@/assets/images/header-logo.webp';

import AccountMenu from './AccountMenu';
import Breadcrumbs from './Breadcrumbs';
import GlobalSearch from './GlobalSearch';
import MobileSidebar from './MobileSidebar';

export default function Header() {
  const t = useTranslations('shell.header');

  return (
    <HStack
      paddingBlock={2}
      paddingInline={4}
      borderBottom="1px solid"
      borderBottomColor="gray.200"
    >
      <Image hideBelow="lg" width={192} alt={t('logoAlt')} asChild>
        <NextImage
          priority
          quality={100}
          placeholder="blur"
          src={HeaderLogo}
          alt={t('logoAlt')}
        />
      </Image>

      {/* Phones and tablets: icon, menu, then where you are. */}
      <Image hideFrom="lg" flexShrink={0} alt={t('iconAlt')} asChild>
        <NextImage
          priority
          src="/icon.png"
          width={32}
          height={32}
          alt={t('iconAlt')}
        />
      </Image>
      <MobileSidebar />

      <Box flex={1} minWidth={0} marginLeft={{ base: 1, lg: 8 }}>
        <Box hideFrom="lg">
          <Breadcrumbs compact />
        </Box>
        <Box hideBelow="lg">
          <Breadcrumbs />
        </Box>
      </Box>

      <HStack flexShrink={0} gap={{ base: 1, md: 3 }}>
        <GlobalSearch />
        <AccountMenu />
      </HStack>
    </HStack>
  );
}
