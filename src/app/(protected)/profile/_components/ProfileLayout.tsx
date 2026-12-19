'use client';

import { SimpleGrid } from '@chakra-ui/react';

import type { User } from '@/drizzle/schema';

import PersonalInfo from './PersonalInfo';
import TeamInfo from './TeamInfo';

export default function ProfileLayout({
  user,
  viewOnly,
}: {
  user: User;
  viewOnly: boolean;
}) {
  return (
    <SimpleGrid columns={{ base: 1, lg: 2 }} gap={6} alignItems="start">
      <PersonalInfo user={user} viewOnly={viewOnly} />
      <TeamInfo user={user} viewOnly={viewOnly} />
    </SimpleGrid>
  );
}
