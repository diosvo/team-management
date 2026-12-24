import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Stack } from '@chakra-ui/react';

import { UserRole } from '@/utils/enum';
import { hasPermissions, isSameTeam } from '@/utils/permissions';

import { loadPerformanceFilters } from '@/lib/nuqs';

import { verifySession } from '@/actions/auth';
import { getUserProfile } from '@/actions/user';

import ProfileHeader from '../_components/ProfileHeader';
import ProfileLayout from '../_components/ProfileLayout';
import ProfilePerformance from '../_components/ProfilePerformance';
import ProfileTabs from '../_components/ProfileTabs';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('profile.metadata');
  return { title: t('title'), description: t('description') };
}

export default async function ProfilePage({
  params,
  searchParams = Promise.resolve({}),
}: Pick<PageProps<'/profile/[id]'>, 'params'> &
  Partial<Pick<PageProps<'/profile/[id]'>, 'searchParams'>>) {
  const [{ id }, { from, to, tab }, session, tPerformance] = await Promise.all([
    params,
    loadPerformanceFilters(searchParams),
    verifySession(),
    getTranslations('performance.page'),
  ]);
  const { targetUser, viewOnly } = await getUserProfile(id);
  const isOwn = session?.user.id === targetUser.id;
  // Same rule as `resolveTarget` in the performance actions.
  const { isAdmin } = hasPermissions(session?.user.role as UserRole);
  const isTeamCaptain =
    !!session?.user.is_captain && isSameTeam(session.user, targetUser);
  const canViewPerformance =
    targetUser.role === UserRole.PLAYER && (isAdmin || isTeamCaptain || isOwn);

  return (
    <Stack gap={6} width="full" maxWidth="7xl" marginInline="auto">
      <ProfileHeader user={targetUser} />
      <ProfileTabs
        profile={<ProfileLayout user={targetUser} viewOnly={viewOnly} />}
        performance={
          canViewPerformance && (
            <ProfilePerformance
              target_id={targetUser.id}
              range={{ from, to }}
              tab={tab}
              subject={isOwn ? tPerformance('you') : targetUser.name}
            />
          )
        }
      />
    </Stack>
  );
}
