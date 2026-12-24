'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Tabs } from '@chakra-ui/react';

import type { ProfileSection } from '@/utils/constants';

import { usePerformanceFilters } from '@/lib/nuqs';

type ProfileTabsProps = {
  profile: ReactNode;
  /** Hides the tab bar when unset. */
  performance?: ReactNode;
};

export default function ProfileTabs({
  profile,
  performance,
}: ProfileTabsProps) {
  const t = useTranslations('profile.tabs');
  const [{ section }, setSearchParams] = usePerformanceFilters();
  const canViewPerformance = Boolean(performance);
  const value = canViewPerformance ? section : 'profile';

  return (
    <Tabs.Root
      value={value}
      variant="line"
      lazyMount
      onValueChange={({ value: next }) =>
        setSearchParams({ section: next as ProfileSection })
      }
    >
      {canViewPerformance && (
        <Tabs.List aria-label={t('label')}>
          {(['profile', 'performance'] as const).map((value) => (
            <Tabs.Trigger
              key={value}
              value={value}
              height={11}
              css={{ '--indicator-color': 'colors.primary' }}
              _selected={{ color: 'primary' }}
            >
              {t(value)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      )}

      <Tabs.Content value="profile" paddingTop={6}>
        {profile}
      </Tabs.Content>
      {canViewPerformance && (
        <Tabs.Content value="performance" paddingTop={6}>
          {performance}
        </Tabs.Content>
      )}
    </Tabs.Root>
  );
}
