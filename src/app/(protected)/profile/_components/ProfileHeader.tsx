'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Badge, Box, Heading, HStack, Text, VStack } from '@chakra-ui/react';
import { formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

import { UserRole } from '@/utils/enum';

import type { User } from '@/drizzle/schema';
import { enumFullLabel } from '@/i18n/enums';

import AvatarUploader from './AvatarUploader';

import { positionLabel } from '../_helpers/position';

export default function ProfileHeader({ user }: { user: User }) {
  const t = useTranslations('profile');
  const tEnums = useTranslations('enums');
  const locale = useLocale();

  const isPlayer = user.role === UserRole.PLAYER;
  const jersey = isPlayer ? user.player?.jersey_number : null;
  const position = positionLabel(tEnums, user, enumFullLabel);

  const facts = [
    typeof jersey === 'number' ? `#${jersey}` : null,
    position,
    user.join_date
      ? t('header.memberFor', {
          duration: formatDistanceToNow(user.join_date, {
            locale: locale === 'vi' ? vi : undefined,
          }),
        })
      : null,
  ].filter(Boolean);

  return (
    <HStack gap={4} alignItems="center">
      <Box flexShrink={0}>
        <AvatarUploader user={user} />
      </Box>
      <VStack flex={1} minWidth={0} gap={1} alignItems="start">
        <HStack flexWrap="wrap">
          <Heading
            as="h2"
            size={{ base: 'lg', md: 'xl' }}
            overflowWrap="anywhere"
          >
            {user.name}
          </Heading>
          {user.player?.is_captain && (
            <Badge variant="outline">{t('header.captain')}</Badge>
          )}
        </HStack>
        {facts.length > 0 && (
          <Text textStyle="sm" color="fg.muted">
            {facts.join(' · ')}
          </Text>
        )}
      </VStack>
    </HStack>
  );
}
